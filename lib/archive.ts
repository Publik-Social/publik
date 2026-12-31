/**
 * Her archive: posts only she can see, such as those she had archived on
 * Instagram. They are saved unpublished, so nothing open to others has them:
 * not her page, not her followers' feeds, not other servers. She can publish
 * them, with their old date and without sending them to anyone, or delete them.
 */
import { db } from "@/db/client";
import { reopenEssay } from "@/lib/articles";
import { deletePostRows, getPost, type Post } from "@/lib/posts";
import type { Visibility } from "@/lib/privacy";

/** A clip among pictures is a post of its own that follows them: the two go together here. */
const FOLLOWS_ANOTHER = "EXISTS (SELECT 1 FROM posts first WHERE first.archived_at IS NOT NULL AND p.in_reply_to = '/posts/' || first.id)";

export function countArchived(): number {
  return Number((db.prepare(`SELECT COUNT(*) AS n FROM posts p WHERE archived_at IS NOT NULL AND NOT ${FOLLOWS_ANOTHER}`).get() as { n: number }).n);
}

/** Newest first. */
export function listArchived(limit: number): Post[] {
  const rows = db.prepare(`SELECT id FROM posts p WHERE archived_at IS NOT NULL AND NOT ${FOLLOWS_ANOTHER} ORDER BY created_at DESC, id LIMIT ?`).all(limit) as { id: string }[];
  return rows.map((r) => getPost(r.id)).filter((p): p is Post => p != null);
}

export const isArchived = (id: string): boolean => db.prepare("SELECT 1 FROM posts WHERE id = ? AND archived_at IS NOT NULL").get(id) != null;

/** Whether an upload belongs to an archived post: then it is served to her alone. */
export const inArchive = (mediaId: string): boolean => db.prepare("SELECT 1 FROM media m JOIN posts p ON p.id = m.post_id WHERE m.id = ? AND p.archived_at IS NOT NULL").get(mediaId) != null;

/** The post and what follows it, as far as they are archived. */
function together(id: string): string[] {
  return (db.prepare("SELECT id FROM posts WHERE archived_at IS NOT NULL AND (id = ? OR in_reply_to = '/posts/' || ?)").all(id, id) as { id: string }[]).map((r) => r.id);
}

/** On her page with its old date. Nothing goes to followers, as with everything she brought (lib/importing). */
export function publishArchived(ids: string[], visibility: Visibility): void {
  const publish = db.prepare("UPDATE posts SET published_at = created_at, archived_at = NULL, quiet = 1, visibility = ? WHERE id = ? AND archived_at IS NOT NULL");
  for (const id of ids)
    for (const each of together(id)) {
      // the text first: a line in it must never go out with what comes after
      reopenEssay(each, visibility);
      publish.run(visibility, each);
    }
}

export function deleteArchived(ids: string[]): void {
  for (const id of ids) for (const each of together(id)) deletePostRows(each);
}
