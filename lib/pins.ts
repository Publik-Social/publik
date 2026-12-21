/**
 * Pinned posts: up to three of her public posts held at the top of her
 * profile, newest pin first. Other servers read them from the `featured`
 * collection (federation/index.ts), which is what Mastodon calls pins.
 * Public posts only, never replies or stories, so visitors, followers and
 * other servers all see the same ones.
 */
import { db } from "@/db/client";
import { getPost, type Post } from "@/lib/posts";

export const MAX_PINS = 3;

/** a post that was pinned and later made followers-only stops showing, without being unpinned */
const SHOWN = "pinned_at IS NOT NULL AND visibility = 'public' AND published_at IS NOT NULL AND kind != 'story' AND in_reply_to IS NULL";

export function listPinned(): Post[] {
  const rows = db.prepare(`SELECT id FROM posts WHERE ${SHOWN} ORDER BY pinned_at DESC LIMIT ?`).all(MAX_PINS) as { id: string }[];
  return rows.map((r) => getPost(r.id)).filter((p): p is Post => p != null);
}

export type PinError = "unknown-post" | "not-public" | "reply" | "full";

export function pinPost(id: string, now = new Date()): PinError | null {
  const post = getPost(id);
  if (!post || post.kind === "story" || post.published_at == null) return "unknown-post";
  if (post.in_reply_to) return "reply";
  if (post.visibility !== "public") return "not-public";
  if (post.pinned_at) return null;
  if (listPinned().length >= MAX_PINS) return "full";
  db.prepare("UPDATE posts SET pinned_at = ? WHERE id = ?").run(now.toISOString(), id);
  return null;
}

/** false when it wasn't pinned */
export function unpinPost(id: string): boolean {
  return Number(db.prepare("UPDATE posts SET pinned_at = NULL WHERE id = ? AND pinned_at IS NOT NULL").run(id).changes) > 0;
}
