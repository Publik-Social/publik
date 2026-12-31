/**
 * A draft she shows to a few people before it's out. Whoever has the link
 * reads it as it is now and comments in the text with only a name. The link
 * stops when she says so; once the essay is published it leads there.
 */
import { randomBytes } from "node:crypto";
import { db, setUpTables } from "@/db/client";
import { getArticle, type ArticleRow } from "@/lib/articles";

setUpTables(() => {
  db.exec(`
  CREATE TABLE IF NOT EXISTS shared_drafts (
    token      TEXT PRIMARY KEY,
    post_id    TEXT NOT NULL UNIQUE REFERENCES posts(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  )
`);
});

export function draftHref(post: string): string | null {
  const row = db.prepare("SELECT token FROM shared_drafts WHERE post_id = ?").get(post) as { token: string } | undefined;
  return row ? `/draft/${row.token}` : null;
}

/** The link, made the first time. Only for what isn't published. */
export function shareDraft(post: string): string | null {
  const article = getArticle(post);
  if (!article || article.published_at) return null;
  db.prepare("INSERT INTO shared_drafts (token, post_id) VALUES (?, ?) ON CONFLICT(post_id) DO NOTHING").run(randomBytes(18).toString("base64url"), post);
  return draftHref(post);
}

/** The old link is dead; sharing again makes a new one. */
export const stopSharing = (post: string): void => void db.prepare("DELETE FROM shared_drafts WHERE post_id = ?").run(post);

export function draftByToken(token: unknown): ArticleRow | null {
  if (typeof token !== "string" || !/^[\w-]{24}$/.test(token)) return null;
  const row = db.prepare("SELECT d.post_id FROM shared_drafts d JOIN posts p ON p.id = d.post_id WHERE d.token = ? AND p.archived_at IS NULL").get(token) as { post_id: string } | undefined;
  return row ? getArticle(row.post_id) : null;
}
