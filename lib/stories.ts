/**
 * Stories shared Publik-to-Publik. Her live stories are served as a
 * private collection, /users/{handle}/stories, advertised in the actor's
 * `streams`. It only answers requests signed by one of her followers.
 * Every Publik install is one person, so the signer IS the viewer.
 * Story media is gated the same way, and expiry is enforced here at the
 * source, so nothing has to be deleted elsewhere.
 */
import { db } from "@/db/client";
import { listPosts, type Post } from "@/lib/posts";

/** her stories that haven't expired yet, oldest first */
export function liveStories(): Post[] {
  return listPosts("story").sort((a, b) =>
    (a.published_at ?? a.created_at).localeCompare(b.published_at ?? b.created_at),
  );
}

export function isFollower(actorUri: string | null | undefined): boolean {
  if (!actorUri) return false;
  return Boolean(db.prepare("SELECT 1 FROM followers WHERE follower_uri = ?").get(actorUri));
}

/** When a media file belongs to a story: which one, and is it still live? */
export function storyOfMedia(mediaId: string, now = new Date()): { postId: string; live: boolean } | null {
  const row = db
    .prepare(
      `SELECT p.id, p.expires_at FROM media m JOIN posts p ON p.id = m.post_id
       WHERE m.id = ? AND p.kind = 'story'`,
    )
    .get(mediaId) as { id: string; expires_at: string | null } | undefined;
  if (!row) return null;
  return { postId: String(row.id), live: row.expires_at == null || Date.parse(row.expires_at) > now.getTime() };
}
