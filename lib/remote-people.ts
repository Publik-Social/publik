/**
 * The lists behind someone's counts on their profile: who follows them
 * (readers) and who they follow. Only for a profile she has opened (its
 * collection URIs come from the cached profile, never from the browser),
 * first page only, at most MAX people. Names come from what is already
 * known locally; the rest are looked up on their servers, signed as her.
 *
 * Many servers hide these lists (Mastodon has a setting for it, and some
 * answer only with the count): that is reported as "hidden".
 */
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { followingStates, type FollowState } from "@/lib/followers";
import { safeUrl } from "@/lib/people-href";
import { stripHtml } from "@/lib/text";
import type { RemoteProfile } from "@/lib/remote-profile";

export type RemotePerson = { actor_uri: string; handle: string | null; name: string | null; avatar: string | null; state: FollowState };
export type RemotePeople = { ok: true; people: RemotePerson[]; total: number | null } | { ok: false; error: "hidden" | "unknown" };

export type PeopleDeps = { load: (url: string) => Promise<unknown> };

async function defaultDeps(): Promise<PeopleDeps> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return { load: async (url) => (await documentLoader(url)).document };
}

const MAX = 40;
const TIMEOUT_MS = 8000;
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: RemotePeople }>();

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const idOf = (v: unknown) => (typeof v === "string" ? safeUrl(v) : isObj(v) ? safeUrl(v.id) : null);
const urlOf = (v: unknown): string | null => {
  for (const x of Array.isArray(v) ? v : [v]) {
    const u = typeof x === "string" ? safeUrl(x) : isObj(x) ? (safeUrl(x.href) ?? urlOf(x.url)) : null;
    if (u) return u;
  }
  return null;
};
const withTimeout = <T,>(p: Promise<T>) =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS))]);

/** who someone is, from anything already stored about them */
function knownLocally(uri: string): { handle: string | null; name: string | null; avatar: string | null } | null {
  const row = db
    .prepare(
      `SELECT
         COALESCE((SELECT handle FROM followers WHERE follower_uri = ?), (SELECT handle FROM following WHERE actor_uri = ?),
                  (SELECT handle FROM remote_actors WHERE actor_uri = ?),
                  (SELECT actor_handle FROM inbox_items WHERE actor_uri = ? AND actor_handle IS NOT NULL LIMIT 1)) AS handle,
         COALESCE((SELECT name FROM followers WHERE follower_uri = ?), (SELECT name FROM following WHERE actor_uri = ?),
                  (SELECT actor_name FROM inbox_items WHERE actor_uri = ? AND actor_name IS NOT NULL LIMIT 1)) AS name,
         COALESCE((SELECT avatar FROM followers WHERE follower_uri = ?),
                  (SELECT actor_avatar FROM inbox_items WHERE actor_uri = ? AND actor_avatar IS NOT NULL ORDER BY created_at DESC LIMIT 1)) AS avatar`,
    )
    .get(uri, uri, uri, uri, uri, uri, uri, uri, uri) as { handle: string | null; name: string | null; avatar: string | null };
  // a name is what makes the row readable; without one, ask their server
  return row.handle && row.name ? row : null;
}

async function lookup(deps: PeopleDeps, uri: string): Promise<Omit<RemotePerson, "state" | "actor_uri">> {
  const local = knownLocally(uri);
  if (local) return local;
  try {
    const actor = await withTimeout(deps.load(uri));
    if (!isObj(actor) || idOf(actor.id) !== uri) throw new Error("not an actor");
    const user = typeof actor.preferredUsername === "string" ? actor.preferredUsername : null;
    return {
      handle: user ? `@${user}@${new URL(uri).host}` : null,
      name: typeof actor.name === "string" ? stripHtml(actor.name) || null : null,
      avatar: urlOf(actor.icon),
    };
  } catch {
    return { handle: null, name: null, avatar: null };
  }
}

/** The first page of someone's followers ("readers") or following, with names. */
export async function remotePeople(actorUri: string, which: "readers" | "following", deps?: PeopleDeps): Promise<RemotePeople> {
  const key = `${which}:${actorUri}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return withStates(hit.value);

  const row = db.prepare("SELECT profile_json FROM remote_actors WHERE actor_uri = ?").get(actorUri) as { profile_json: string } | undefined;
  if (!row) return { ok: false, error: "unknown" };
  const profile = JSON.parse(row.profile_json) as RemoteProfile;
  const collection = which === "readers" ? profile.followersUri : profile.followingUri;
  if (!collection) return { ok: false, error: "hidden" };

  const d = deps ?? (await defaultDeps());
  let value: RemotePeople;
  try {
    const c = await withTimeout(d.load(collection));
    if (!isObj(c)) throw new Error("not a collection");
    const total = typeof c.totalItems === "number" ? c.totalItems : null;
    let items = c.orderedItems ?? c.items;
    if (!Array.isArray(items)) {
      const first = c.first;
      const page = isObj(first) && (first.orderedItems || first.items) ? first : idOf(first) ? await withTimeout(d.load(idOf(first)!)) : null;
      items = isObj(page) ? (page.orderedItems ?? page.items) : null;
    }
    const uris = (Array.isArray(items) ? items : []).map(idOf).filter((u): u is string => !!u).slice(0, MAX);
    if (uris.length === 0 && total !== 0) {
      value = { ok: false, error: "hidden" };
    } else {
      const people = await Promise.all(
        uris.map(async (uri) => ({ actor_uri: uri, ...(await lookup(d, uri)), state: "none" as const })),
      );
      value = { ok: true, people, total };
    }
  } catch {
    value = { ok: false, error: "hidden" };
  }
  cache.set(key, { at: Date.now(), value });
  return withStates(value);
}

/** whether she follows each of them, as of now (the list itself is cached) */
function withStates(value: RemotePeople): RemotePeople {
  if (!value.ok) return value;
  const states = followingStates();
  return { ...value, people: value.people.map((p) => ({ ...p, state: states.get(p.actor_uri) ?? "none" })) };
}
