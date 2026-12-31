/**
 * What came back to her posts: likes, boosts and public replies that
 * reached this server, counted once per remote actor. Only what was
 * delivered here is counted, so the numbers can trail the author's home
 * server. Fine for a calm "people noticed" line.
 */
import { cache } from "react";
import { db } from "@/db/client";
import { localPostIdOf } from "@/lib/activity";

export type Reactions = { likes: number; boosts: number; replies: number };

const EMPTY: Reactions = { likes: 0, boosts: 0, replies: 0 };

/** postId -> counts, built from one pass over inbox_items. */
export function reactionCountsUncached(): Map<string, Reactions> {
  const ids = new Set(
    (db.prepare("SELECT id FROM posts").all() as { id: string }[]).map((r) => String(r.id)),
  );
  const exists = (id: string) => ids.has(id);
  const rows = db
    .prepare(
      `SELECT DISTINCT activity_type, actor_uri, object_uri, in_reply_to FROM inbox_items
       WHERE (activity_type IN ('Like', 'Announce') AND object_uri IS NOT NULL)
          OR (activity_type = 'Create' AND in_reply_to IS NOT NULL AND direct = 0)`,
    )
    .all() as { activity_type: string; actor_uri: string; object_uri: string | null; in_reply_to: string | null }[];

  const seen = new Set<string>();
  const out = new Map<string, Reactions>();
  for (const r of rows) {
    const key: keyof Reactions | null =
      r.activity_type === "Like" ? "likes" : r.activity_type === "Announce" ? "boosts" : "replies";
    const postId = localPostIdOf(key === "replies" ? r.in_reply_to : r.object_uri, exists);
    if (!postId) continue;
    // likes/boosts: once per actor; replies: every reply counts (DISTINCT already per row)
    if (key !== "replies") {
      const dedupe = `${key}|${postId}|${r.actor_uri}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
    }
    const counts = out.get(postId) ?? { ...EMPTY };
    counts[key] += 1;
    out.set(postId, counts);
  }
  return out;
}

/** Per-request memo: the profile renders many cards from one pass. */
export const reactionCounts = cache(reactionCountsUncached);

export function reactionsFor(postId: string): Reactions {
  return reactionCounts().get(postId) ?? EMPTY;
}
