/**
 * Posts their author deleted, still on her side. A Delete normally
 * removes them as it arrives, but one can be missed (a server that was
 * down, or Publik before 2026-12-21, whose Deletes named the wrong id).
 * When she opens someone's profile, the newest posts of theirs that
 * reached her are asked for again, signed as her; a 404 or 410, or a
 * Tombstone, means it's gone, so her copy goes too. At most once an hour
 * per person, only on that person's own server.
 */
import { signRequest } from "@fedify/fedify";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { forgetPost } from "@/lib/picks";
import { mayFetch } from "@/lib/remote-follow";

const EVERY_MS = 60 * 60_000;
const MAX_CHECKED = 24;
const lastRun = new Map<string, number>();

export type GoneDeps = { get: (url: string) => Promise<{ status: number; type?: unknown }> };

async function defaultDeps(): Promise<GoneDeps> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const [pair] = await ctx.getActorKeyPairs(config.handle);
  return {
    get: async (url) => {
      if (!(await mayFetch(url))) throw new Error("not a public address");
      const headers = new Headers({ Accept: 'application/activity+json, application/ld+json; profile="https://www.w3.org/ns/activitystreams"' });
      const req = pair ? await signRequest(new Request(url, { headers }), pair.privateKey, pair.keyId) : new Request(url, { headers });
      const res = await fetch(req, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
      if (!res.ok) return { status: res.status };
      const json = (await res.json().catch(() => null)) as { type?: unknown } | null;
      return { status: res.status, type: json?.type };
    },
  };
}

/** Drop her copies of this person's posts that their server says are gone. Returns how many. */
export async function pruneGonePosts(actorUri: string, opts: { deps?: GoneDeps; now?: number } = {}): Promise<number> {
  const now = opts.now ?? Date.now();
  if (now - (lastRun.get(actorUri) ?? 0) < EVERY_MS) return 0;
  lastRun.set(actorUri, now);
  let host: string;
  try {
    host = new URL(actorUri).host;
  } catch {
    return 0;
  }
  const rows = db
    .prepare(
      `SELECT DISTINCT object_uri FROM inbox_items
        WHERE actor_uri = ? AND activity_type = 'Create' AND direct = 0 AND object_uri IS NOT NULL
        ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT ?`,
    )
    .all(actorUri, MAX_CHECKED) as { object_uri: string }[];
  // their own posts on their own server only: never a fetch anywhere else
  const uris = rows.map((r) => String(r.object_uri)).filter((u) => {
    try {
      const url = new URL(u);
      return url.host === host && /^https?:$/.test(url.protocol);
    } catch {
      return false;
    }
  });
  if (uris.length === 0) return 0;
  const deps = opts.deps ?? (await defaultDeps());
  const gone: string[] = [];
  for (const uri of uris) {
    try {
      const r = await deps.get(uri);
      if (r.status === 404 || r.status === 410 || r.type === "Tombstone") gone.push(uri);
    } catch {
      // unreachable is not gone
    }
  }
  for (const uri of gone) removeGone(uri, actorUri);
  return gone.length;
}

/** Her copies of one of their posts: the inbox row, the cached object, and its place in their cached profile. */
export function removeGone(objectUri: string, actorUri: string): void {
  forgetPost(objectUri, actorUri);
  db.prepare("DELETE FROM inbox_items WHERE object_uri = ? AND actor_uri = ?").run(objectUri, actorUri);
  db.prepare("DELETE FROM remote_objects WHERE object_uri = ? AND actor_uri = ?").run(objectUri, actorUri);
  // the cached profile (their outbox page) is fetched again on the next visit
  db.prepare("UPDATE remote_actors SET fetched_at = '1970-01-01T00:00:00Z' WHERE actor_uri = ?").run(actorUri);
}
