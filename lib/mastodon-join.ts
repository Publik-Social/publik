/**
 * "Sign in with Mastodon" on a group page (groups phase 2). A visitor names
 * their server; we send them to sign in there and allow one thing, following
 * accounts. Back here, their server follows the group for them, and the key
 * they gave us is handed back at once: nothing of theirs is kept.
 *
 * Works with Mastodon and the apps that speak its API (GoToSocial, Pleroma,
 * Akkoma, Pixelfed...). Anything else falls back to copying the address.
 *
 * Every request goes to a server the visitor named, so it is fenced in the
 * way lib/remote-follow is: https, a public hostname, no redirects, a short
 * timeout and a small answer.
 */
import { randomBytes } from "node:crypto";
import { db, setUpTables } from "@/db/client";
import { config } from "@/lib/config";
import { publicHttpsUrl, readSmallJson } from "@/lib/remote-follow";

setUpTables(() => {
  db.exec(`
-- the app we registered on each server (one per server, reused)
CREATE TABLE IF NOT EXISTS oauth_apps (
  server         TEXT PRIMARY KEY,
  client_id      TEXT NOT NULL,
  client_secret  TEXT NOT NULL,
  redirect_uri   TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
-- a sign-in under way: which group, on which server (minutes, then gone)
CREATE TABLE IF NOT EXISTS oauth_states (
  state       TEXT PRIMARY KEY,
  server      TEXT NOT NULL,
  group_id    TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
`);
});

/** Only what joining needs: find the group, follow it. */
const SCOPES = "read:search write:follows";
const STATE_MINUTES = 15;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export type JoinError = "server" | "unsupported" | "expired" | "denied" | "failed";
export type JoinResult = { groupId: string; outcome: "joined" | "requested" } | { groupId: string | null; error: JoinError };

/** Local testing only (two copies on localhost): plain http and private addresses. */
const devMode = () => process.env.PUBLIK_ALLOW_PRIVATE_ADDRESS === "1";

export function redirectUri(): string {
  return new URL("/api/groups/mastodon", config.origin).href;
}

/** "you@mastodon.social", "@you@mastodon.social", "mastodon.social" or a link → "mastodon.social". */
export function serverOf(raw: string): string | null {
  let s = String(raw ?? "").trim().toLowerCase();
  if (!s || s.length > 300) return null;
  s = s.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const at = s.lastIndexOf("@");
  if (at >= 0) s = s.slice(at + 1);
  if (devMode() && /^localhost:\d+$/.test(s)) return s;
  return HOST.test(s) ? s : null;
}

function base(server: string): string {
  return devMode() && server.startsWith("localhost:") ? `http://${server}` : `https://${server}`;
}

/** A request to the visitor's server, fenced: public https only, no redirects, 8 seconds, a small answer. */
async function ask(server: string, path: string, init: RequestInit = {}): Promise<unknown> {
  const raw = base(server) + path;
  const url = devMode() && raw.startsWith("http://localhost:") ? new URL(raw) : await publicHttpsUrl(raw);
  if (!url) throw new Error("server not allowed");
  const res = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(8000), headers: { accept: "application/json", ...(init.headers ?? {}) } });
  if (!res.ok) throw Object.assign(new Error(`${res.status} from ${server}${path}`), { status: res.status });
  return readSmallJson(res);
}

function form(fields: Record<string, string>): RequestInit {
  return { method: "POST", body: new URLSearchParams(fields), headers: { "content-type": "application/x-www-form-urlencoded" } };
}

async function appFor(server: string): Promise<{ client_id: string; client_secret: string }> {
  const uri = redirectUri();
  const saved = db.prepare("SELECT client_id, client_secret FROM oauth_apps WHERE server = ? AND redirect_uri = ?").get(server, uri) as
    | { client_id: string; client_secret: string }
    | undefined;
  if (saved) return saved;
  const made = (await ask(
    server,
    "/api/v1/apps",
    form({ client_name: `Groups on ${new URL(config.origin).host}`, redirect_uris: uri, scopes: SCOPES, website: config.origin }),
  )) as { client_id?: unknown; client_secret?: unknown } | null;
  if (typeof made?.client_id !== "string" || typeof made?.client_secret !== "string") throw new Error("no app");
  db.prepare("INSERT OR REPLACE INTO oauth_apps (server, client_id, client_secret, redirect_uri) VALUES (?, ?, ?, ?)").run(server, made.client_id, made.client_secret, uri);
  return { client_id: made.client_id, client_secret: made.client_secret };
}

/** Where to send the visitor to sign in, or why we can't. */
export async function beginJoin(groupId: string, rawServer: string): Promise<{ url: string } | { error: JoinError }> {
  const server = serverOf(rawServer);
  if (!server) return { error: "server" };
  let app;
  try {
    app = await appFor(server);
  } catch {
    return { error: "unsupported" };
  }
  db.prepare("DELETE FROM oauth_states WHERE created_at < ?").run(new Date(Date.now() - STATE_MINUTES * 60_000).toISOString().slice(0, 19) + "Z");
  const state = randomBytes(18).toString("base64url");
  db.prepare("INSERT INTO oauth_states (state, server, group_id) VALUES (?, ?, ?)").run(state, server, groupId);
  const url = new URL(base(server) + "/oauth/authorize");
  url.search = new URLSearchParams({ client_id: app.client_id, redirect_uri: redirectUri(), response_type: "code", scope: SCOPES, state }).toString();
  return { url: url.href };
}

/**
 * Back from their server: trade the code for a key, find the group on their
 * server, follow it, and hand the key back. `groupActor` gives a group's
 * address for the search.
 */
export async function finishJoin(code: string | null, state: string | null, groupActor: (groupId: string) => string, error?: string | null): Promise<JoinResult> {
  const row = state
    ? (db.prepare("SELECT server, group_id, created_at FROM oauth_states WHERE state = ?").get(state) as { server: string; group_id: string; created_at: string } | undefined)
    : undefined;
  if (!row) return { groupId: null, error: "expired" };
  db.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
  const groupId = row.group_id;
  if (Date.parse(row.created_at) < Date.now() - STATE_MINUTES * 60_000) return { groupId, error: "expired" };
  if (error || !code) return { groupId, error: "denied" };
  const server = row.server;
  let token: string | null = null;
  let app: { client_id: string; client_secret: string };
  try {
    app = await appFor(server);
    const got = (await ask(
      server,
      "/oauth/token",
      form({ grant_type: "authorization_code", code, client_id: app.client_id, client_secret: app.client_secret, redirect_uri: redirectUri(), scope: SCOPES }),
    )) as { access_token?: unknown } | null;
    if (typeof got?.access_token !== "string") return { groupId, error: "failed" };
    token = got.access_token;
    const auth = { headers: { authorization: `Bearer ${token}` } };
    const found = (await ask(server, `/api/v2/search?${new URLSearchParams({ q: groupActor(groupId), resolve: "true", type: "accounts", limit: "1" })}`, auth)) as {
      accounts?: { id?: unknown }[];
    } | null;
    const id = found?.accounts?.[0]?.id;
    if (typeof id !== "string" && typeof id !== "number") return { groupId, error: "failed" };
    const rel = (await ask(server, `/api/v1/accounts/${encodeURIComponent(String(id))}/follow`, { method: "POST", ...auth })) as {
      following?: unknown;
      requested?: unknown;
    } | null;
    return { groupId, outcome: rel?.following === true ? "joined" : "requested" };
  } catch (e) {
    console.error("[groups] sign in with Mastodon failed:", e);
    return { groupId, error: "failed" };
  } finally {
    // the key was for this one follow: give it back
    if (token) {
      const a = db.prepare("SELECT client_id, client_secret FROM oauth_apps WHERE server = ?").get(server) as { client_id: string; client_secret: string } | undefined;
      if (a) await ask(server, "/oauth/revoke", form({ client_id: a.client_id, client_secret: a.client_secret, token })).catch(() => {});
    }
  }
}
