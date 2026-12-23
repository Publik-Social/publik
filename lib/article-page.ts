/**
 * What the reading page (/a/[slug], design round 3) adds around an
 * article's sanitized HTML: the lede and drop cap on a real opening
 * paragraph, credits under pull quotes, the replies that reached this
 * server, and one more essay to read next.
 */
import { warningOf } from "@/lib/sensitive";
import { db } from "@/db/client";
import { localPostIdOf } from "@/lib/activity";
import { isPublicObject } from "@/lib/addressing";
import { stripHtml, withoutLeadingMentions } from "@/lib/text";
import { config } from "@/lib/config";
import type { ArticleRow } from "@/lib/articles";


/** Shorter openings than this get neither drop cap nor lede: a 5-line cap beside one line looks broken. */
const OPENING_MIN = 160;
const LEDE_WORDS = 3;

/**
 * Marks the opening paragraph (class "first": the drop cap) and sets its
 * first words in small caps (span.lede), as the mock does with "For ten
 * years". Only when the article opens with a paragraph of plain text that is
 * long enough. Input must already be sanitized.
 */
export function withOpening(html: string): string {
  const m = /^<p>([\s\S]*?)<\/p>/.exec(html);
  if (!m) return html;
  const inner = m[1];
  if (stripHtml(inner).length < OPENING_MIN) return html;
  // the first words as written (a prefix of inner), plain text only, with more text after them
  const head = new RegExp(`^(?:[^<\\s]+[ \\t]+){${LEDE_WORDS - 1}}[^<\\s]+(?=[ \\t])`).exec(inner)?.[0] ?? "";
  // stop at the first punctuation so "Yes, and then" becomes "Yes,"
  const lede = (/^[^,.:!?—–]*[,.:!?—–]?/.exec(head)?.[0] ?? "").trimEnd();
  const body = lede ? `<span class="lede">${lede}</span>${inner.slice(lede.length)}` : inner;
  return `<p class="first">${body}</p>${html.slice(m[0].length)}`;
}

export type ArticleReply = {
  uri: string;
  name: string;
  handle: string | null;
  avatar: string | null;
  text: string;
  /** marked sensitive by its author: the warning it folds behind (lib/sensitive) */
  warning: string | null;
  at: string;
};

/**
 * Replies to this article that reached this server, oldest first, one per
 * reply object. Visitors only see replies their authors made public; she
 * sees every non-direct one.
 */
export function repliesTo(postId: string, { publicOnly }: { publicOnly: boolean }): ArticleReply[] {
  const rows = db
    .prepare(
      `SELECT object_uri, actor_uri, actor_name, actor_handle, actor_avatar, content, summary, in_reply_to, object_json,
              COALESCE(occurred_at, created_at) AS at
         FROM inbox_items
        WHERE activity_type = 'Create' AND direct = 0 AND in_reply_to LIKE ?
        ORDER BY at ASC`,
    )
    .all(`%/posts/${postId}%`) as {
    object_uri: string | null;
    actor_uri: string;
    actor_name: string | null;
    actor_handle: string | null;
    actor_avatar: string | null;
    content: string | null;
    summary: string | null;
    in_reply_to: string;
    object_json: string | null;
    at: string;
  }[];
  // a reply in a group starts with the group's address (and often hers): not part of what they said
  const groupHandle = (db.prepare("SELECT to_group_handle FROM posts WHERE id = ?").get(postId) as { to_group_handle: string | null } | undefined)?.to_group_handle;
  const leading = groupHandle ? [groupHandle, config.handle] : [];
  const seen = new Set<string>();
  const out: ArticleReply[] = [];
  for (const r of rows) {
    if (localPostIdOf(r.in_reply_to) !== postId) continue;
    const key = r.object_uri ?? `${r.actor_uri}|${r.at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (publicOnly && !isPublicObject(r.object_json)) continue;
    const text = withoutLeadingMentions(stripHtml(r.content ?? "").trim(), leading).trim();
    if (!text) continue;
    // visitors to her pages never see a reply its author marked sensitive
    const warning = warningOf(r.object_json, r.summary);
    if (warning && publicOnly) continue;
    out.push({
      uri: r.object_uri ?? r.actor_uri,
      name: r.actor_name || r.actor_handle || r.actor_uri,
      handle: r.actor_handle,
      avatar: r.actor_avatar,
      text,
      warning,
      at: r.at,
    });
  }
  return out;
}

/** One more public essay for the end card: the one before this, else the newest other one. */
export function moreFrom(article: ArticleRow): { title: string; slug: string; published_at: string } | null {
  const rows = db
    .prepare(
      `SELECT title, slug, published_at FROM posts
        WHERE kind = 'article' AND published_at IS NOT NULL AND slug IS NOT NULL
          AND visibility = 'public' AND id != ?
        ORDER BY published_at DESC`,
    )
    .all(article.id) as { title: string; slug: string; published_at: string }[];
  if (rows.length === 0) return null;
  const at = article.published_at ?? "";
  return rows.find((r) => r.published_at < at) ?? rows[0];
}
