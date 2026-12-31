import { linkSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { db, newId, transaction, UPLOAD_DIR } from "@/db/client";
import { config } from "@/lib/config";
import { newMediaId } from "@/lib/media-id";
import { movePicks } from "@/lib/picks";

/**
 * Give a post a new id, keeping its date, its pictures and, for an essay,
 * its address (/a/{slug}). Showing a post to fewer people needs this: other
 * servers keep the audience a post arrived with, so an Update carrying the
 * full text would land in copies that are still public. The old id is
 * deleted out there instead, and servers never take a deleted id again.
 * Its pictures get new addresses too: the old ones were open to everyone.
 */
export function renewPostId(id: string): string {
  const next = newId();
  const old: string[] = [];
  transaction(() => {
    // media rows point at the post: check them at COMMIT, not in between
    db.exec("PRAGMA defer_foreign_keys = ON");
    db.prepare("UPDATE posts SET id = ? WHERE id = ?").run(next, id);
    db.prepare("UPDATE media SET post_id = ? WHERE post_id = ?").run(next, id);
    // so importing the same file again still finds it, and undo too
    db.prepare("UPDATE import_items SET post_id = ? WHERE post_id = ?").run(next, id);
    movePicks(id, next);
    // the yes to a quote was for the old address: it goes on as a link
    db.prepare("UPDATE quotes SET post_id = ?, stamp = NULL, state = CASE WHEN stamp IS NULL THEN state ELSE 'refused' END WHERE post_id = ?").run(next, id);
    // her own posts that continue this one
    const origin = config.origin.replace(/\/$/, "");
    for (const base of ["", origin]) db.prepare("UPDATE posts SET in_reply_to = ? WHERE in_reply_to = ?").run(`${base}/posts/${next}`, `${base}/posts/${id}`);
    old.push(...renewMediaIds(next));
  });
  // the old addresses stop working once the new ones are saved
  for (const file of old) rmSync(file, { force: true });
  return next;
}

/** New addresses for a post's pictures. Returns the old files, to delete after COMMIT. */
function renewMediaIds(postId: string): string[] {
  const media = db.prepare("SELECT id, original FROM media WHERE post_id = ? AND path LIKE '/api/media/%'").all(postId) as {
    id: string;
    original: string | null;
  }[];
  if (media.length === 0) return [];
  const names = readdirSync(UPLOAD_DIR);
  const old: string[] = [];
  for (const m of media) {
    // a picture another essay also shows keeps its address, or it would go missing there
    if (db.prepare("SELECT 1 FROM posts WHERE id != ? AND instr(content_html || COALESCE(rest_html, ''), ?) > 0").get(postId, `/api/media/${m.id}`)) continue;
    const files = names.filter((n) => n.startsWith(`${m.id}.`) || n === m.original);
    if (files.length === 0) continue;
    const next = newMediaId();
    const renamed = (name: string) => next + name.slice(m.id.length);
    for (const name of files) {
      linkSync(path.join(UPLOAD_DIR, name), path.join(UPLOAD_DIR, renamed(name)));
      old.push(path.join(UPLOAD_DIR, name));
    }
    db.prepare("UPDATE media SET id = ?, path = ?, original = ? WHERE id = ?").run(next, `/api/media/${next}`, m.original && renamed(m.original), m.id);
    db.prepare(
      `UPDATE posts SET content_html = replace(content_html, ?1, ?2), rest_html = replace(rest_html, ?1, ?2),
         cover_media_id = CASE WHEN cover_media_id = ?3 THEN ?4 ELSE cover_media_id END
       WHERE id = ?5`,
    ).run(`/api/media/${m.id}"`, `/api/media/${next}"`, m.id, next, postId);
  }
  return old;
}
