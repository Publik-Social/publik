/**
 * Who can see a post that is already out: everyone, her followers, or only
 * her (then it is in her archive, lib/archive.ts). Showing it to more people
 * is a change here. Showing it to fewer takes the copies on other servers
 * down first, and the post goes on under a new id (lib/renew.ts): the likes,
 * reposts and replies belonged to the old one, so she is asked before.
 *
 * Posts that were never sent to followers (brought from another service, or
 * published from the archive) stay quiet: changing them sends no new post.
 */
import { db } from "@/db/client";
import { isArchived, publishArchived } from "@/lib/archive";
import { setEssayAudience } from "@/lib/articles";
import { deliver, deliverUpdate, sendDelete } from "@/lib/deliver";
import { cancelMailing, moveMailing } from "@/lib/email/mailings";
import { getPost, type Post } from "@/lib/posts";
import { parseVisibility, type Visibility } from "@/lib/privacy";
import { renewPostId } from "@/lib/renew";

export type Audience = Visibility | "me";

export const parseAudience = (value: unknown): Audience | undefined => (value === "me" ? "me" : parseVisibility(value));

/**
 * Not stories (gone in a day), not episodes (podcast apps know them by their
 * id), and not what she wrote to others: a reply or a post in a group is part
 * of a conversation held elsewhere.
 */
const CHANGEABLE = "kind NOT IN ('story', 'episode') AND to_group IS NULL AND reply_to_actor IS NULL";

function sentToFollowers(id: string): boolean {
  return db.prepare("SELECT 1 FROM posts p WHERE id = ? AND quiet = 0 AND NOT EXISTS (SELECT 1 FROM import_items i WHERE i.post_id = p.id AND i.draft = 0)").get(id) != null;
}

/** The post, then her own posts that continue it (a clip among pictures, a brought thread). */
function withRest(id: string): string[] {
  const rows = db
    .prepare(
      `WITH RECURSIVE t(id, n) AS (
         SELECT id, 0 FROM posts WHERE id = ?
         UNION SELECT p.id, t.n + 1 FROM posts p JOIN t ON p.in_reply_to = '/posts/' || t.id WHERE t.n < 500
       )
       SELECT t.id FROM t JOIN posts p ON p.id = t.id WHERE ${CHANGEABLE} ORDER BY t.n`,
    )
    .all(id) as { id: string }[];
  return rows.map((r) => r.id);
}

export async function setAudience(id: string, to: Audience): Promise<void> {
  if (isArchived(id)) {
    if (to !== "me") publishArchived([id], to);
    return;
  }
  if (withRest(id)[0] !== id) return;
  for (const each of withRest(id)) await change(each, to);
}

async function change(id: string, to: Audience): Promise<void> {
  const before = getPost(id);
  if (!before?.published_at || (before.visibility === to && !before.supporters)) return;
  const sent = sentToFollowers(id);
  if (to === "public") {
    if (before.supporters) {
      setEssayAudience(id, "public");
      // the text grew: other servers only take a newer copy
      db.prepare("UPDATE posts SET edited_at = ? WHERE id = ?").run(new Date().toISOString(), id);
    } else db.prepare("UPDATE posts SET visibility = 'public' WHERE id = ?").run(id);
    if (sent) await deliverUpdate(id);
    return;
  }
  // an email that hasn't left stays home
  cancelMailing(id);
  // hidden here first, whatever happens after
  if (to === "me") {
    // the archive goes by created_at, and publishing gives it back as the date
    db.prepare(
      `UPDATE posts SET archived_at = ?, created_at = published_at, published_at = NULL, pinned_at = NULL, delivery_state = 'ok', visibility = 'private'
       WHERE id = ?`,
    ).run(new Date().toISOString(), id);
  } else if (before.supporters) {
    setEssayAudience(id, "private");
  } else {
    db.prepare("UPDATE posts SET visibility = 'private' WHERE id = ?").run(id);
  }
  const next = renewPostId(id);
  moveMailing(id, next);
  await sendDelete(before);
  if (to === "private" && sent) await deliver(next);
}

const OUT = `${CHANGEABLE} AND kind != 'article' AND published_at IS NOT NULL AND in_reply_to IS NULL`;

/** Manage > Posts: what is on her page, newest first. Essays have a page of their own. */
export function listPublished(limit: number, who?: Visibility): Post[] {
  const rows = db.prepare(`SELECT id FROM posts WHERE ${OUT} ${who ? "AND visibility = ?" : ""} ORDER BY published_at DESC, id LIMIT ?`).all(...(who ? [who] : []), limit) as { id: string }[];
  return rows.map((r) => getPost(r.id)).filter((p): p is Post => p != null);
}

export function countPublished(): { public: number; private: number } {
  const n = { public: 0, private: 0 };
  for (const r of db.prepare(`SELECT visibility = 'private' AS closed, COUNT(*) AS n FROM posts WHERE ${OUT} GROUP BY 1`).all() as { closed: number; n: number }[]) n[r.closed ? "private" : "public"] = Number(r.n);
  return n;
}
