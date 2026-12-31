/** Query + insert helpers over the canonical store. UI and federation both read through these. */
import { normalizeLanguage } from "@/lib/language-list";
import { defaultPostLanguage, rememberPostLanguage } from "@/lib/languages";
import { visibilityForNewPost, type Visibility } from "@/lib/privacy";
import { db, newId, transaction, UPLOAD_DIR } from "@/db/client";
import { existsSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import type { Kind } from "@/lib/formats";
import { parseStoryStyle, type StoryStyle } from "@/lib/story-style";
import { deletePicks } from "@/lib/picks";

export { KINDS, TAB_KINDS, type Kind } from "@/lib/formats";

export type MediaRow = {
  id: string;
  position: number;
  media_type: string;
  mime: string;
  path: string;
  alt_text: string | null;
  /** pixel size, when known (videos): portrait clips show as portrait */
  width: number | null;
  height: number | null;
  /** its full-size file was kept for prints; only she can download it */
  original: boolean;
};

export type Post = {
  id: string;
  kind: Kind;
  title: string | null;
  body: string;
  url: string | null;
  published_at: string | null;
  expires_at: string | null;
  created_at: string;
  delivery_state: string;
  /** set when she edited the text after publishing */
  edited_at: string | null;
  /** a reply: the remote post it answers, its author, and "@user@host" */
  in_reply_to: string | null;
  reply_to_actor: string | null;
  /** a group she posted this to (its actor URI and @handle), or null */
  to_group: string | null;
  to_group_handle: string | null;
  /** the group is members-only: the post went to the group alone, privately */
  to_group_private: boolean;
  reply_to_handle: string | null;
  /** 'private' = followers only (published while her profile was private) */
  visibility: Visibility;
  /** an essay whose rest is for supporters: body and media hold only its opening */
  supporters: boolean;
  /** an article written in Publik (edited in /write), not a link-out */
  full_article: boolean;
  /** a published full article's address: /a/{slug} */
  slug: string | null;
  /** a full article's subtitle, cover image and reading time */
  subtitle: string | null;
  cover: MediaRow | null;
  reading_minutes: number;
  media: MediaRow[];
  /** a story's look; null for other kinds and for older stories */
  story_style: StoryStyle | null;
  /** what it is written in (ISO 639-1), sent as contentMap; null for older posts */
  language: string | null;
  /** when she pinned it to the top of her profile (lib/pins); null when it isn't pinned */
  pinned_at: string | null;
  /** a podcast episode's own facts; null for other kinds */
  episode: Episode | null;
};

export type Episode = {
  number: number;
  guid: string;
  /** how long it is */
  seconds: number;
  bytes: number;
  /** what the post opens with in the feed */
  lead: "text" | "picture";
  /** a line from the episode, and when it is said (seconds) */
  quote: string | null;
  quote_at: number | null;
  /** fetched by podcast apps and players, one per listener and day; nothing about who */
  downloads: number;
};

/** An episode as an address: /podcast/12. Everything else has its own rule in postUrl. */
export const episodePath = (post: { episode: { number: number } | null }): string | null =>
  post.episode ? `/podcast/${post.episode.number}` : null;


/**
 * Posts she wrote in a group (to_group) belong to that group's page, not
 * her profile, so profile lists, counts and her outbox leave them out.
 * The same goes for the ones in her archive, which nobody else may see (lib/archive.ts).
 */
const LISTED = "to_group IS NULL AND archived_at IS NULL";

/** A clip taller than it is wide: a reel, with a tab of its own beside Video (lib/reels.ts). Both are `video` posts. */
const IS_REEL = "EXISTS (SELECT 1 FROM media m WHERE m.post_id = p.id AND m.media_type = 'video' AND m.height > m.width)";

/** The posts one tab of the page lists. */
function ofKind(kind: string): { sql: string; params: string[] } {
  if (kind === "reel") return { sql: `kind = 'video' AND ${IS_REEL}`, params: [] };
  if (kind === "video") return { sql: `kind = 'video' AND NOT ${IS_REEL}`, params: [] };
  return { sql: "kind = ?", params: [kind] };
}

const STORY_VISIBLE = "kind = 'story' AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ','now'))";

export function listPosts(kind?: string): Post[] {
  let where: string;
  const params: string[] = [];
  if (kind && kind !== "all") {
    if (kind === "story") {
      where = STORY_VISIBLE;
    } else {
      where = "kind = ?";
      params.push(kind);
    }
  } else {
    // "All" (and the default archive) hides stories — they live in the strip
    // above, the way ephemerals should: opened as rings, not read as feed items
    where = "kind != 'story'";
  }
  const rows = db
    .prepare(
      `SELECT p.* FROM posts p WHERE ${where}
       ORDER BY COALESCE(p.published_at, p.created_at) DESC`,
    )
    .all(...params) as Record<string, unknown>[];
  return rows.map(withMedia);
}

export function getPost(id: string): Post | null {
  const row = db.prepare("SELECT * FROM posts WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? withMedia(row) : null;
}

function withMedia(row: Record<string, unknown>): Post {
  const rest = (row.rest_html as string | null) ?? null;
  const media = db
    .prepare("SELECT id, position, media_type, mime, path, alt_text, width, height, original FROM media WHERE post_id = ? ORDER BY position")
    .all(row.id as string) as unknown as MediaRow[];
  // pictures further down an essay for supporters stay out, like its words
  const plain: MediaRow[] = media.filter((m) => m.id === row.cover_media_id || !rest?.includes(`/api/media/${m.id}"`)).map((m) => ({
    id: String(m.id),
    position: Number(m.position),
    media_type: String(m.media_type),
    mime: String(m.mime),
    path: String(m.path),
    alt_text: (m.alt_text as string | null) ?? null,
    width: m.width == null ? null : Number(m.width),
    height: m.height == null ? null : Number(m.height),
    original: m.original != null,
  }));
  // node:sqlite rows have null prototypes — rebuild as plain literals so they
  // can cross the Server -> Client Component boundary.
  return {
    id: String(row.id),
    kind: row.kind as Post["kind"],
    title: (row.title as string | null) ?? null,
    body: String(row.body ?? ""),
    url: (row.url as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    expires_at: (row.expires_at as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
    delivery_state: String(row.delivery_state ?? "ok"),
    edited_at: (row.edited_at as string | null) ?? null,
    in_reply_to: (row.in_reply_to as string | null) ?? null,
    reply_to_actor: (row.reply_to_actor as string | null) ?? null,
    reply_to_handle: (row.reply_to_handle as string | null) ?? null,
    to_group: (row.to_group as string | null) ?? null,
    to_group_handle: (row.to_group_handle as string | null) ?? null,
    to_group_private: row.to_group_private === "1" || row.to_group_private === 1,
    visibility: row.visibility === "private" ? "private" : "public",
    supporters: rest != null,
    full_article: row.kind === "article" && row.content_html != null,
    slug: (row.slug as string | null) ?? null,
    subtitle: (row.subtitle as string | null) ?? null,
    cover: plain.find((m) => m.id === row.cover_media_id) ?? null,
    reading_minutes: readingMinutesOfText(`${row.body ?? ""} ${(rest ?? "").replace(/<[^>]+>/g, " ")}`),
    media: plain,
    story_style: row.kind === "story" ? parseStoryStyle(row.story_style) : null,
    language: normalizeLanguage(row.language),
    pinned_at: (row.pinned_at as string | null) ?? null,
    episode: row.kind === "episode" ? episodeRow(String(row.id)) : null,
  };
}

function episodeRow(postId: string): Episode | null {
  const e = db
    .prepare("SELECT number, guid, seconds, bytes, lead, quote, quote_at, downloads FROM episodes WHERE post_id = ?")
    .get(postId) as Episode | undefined;
  return e ? { ...e } : null;
}

/** body is the article's plain text, so this matches lib/articles' readingMinutes */
export function readingMinutesOfText(text: string): number {
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 230));
}

export type NewMediaRef = { id: string; alt_text?: string; width?: number; height?: number };

export type NewPost = {
  kind: Kind;
  title?: string;
  url?: string;
  body: string;
  media?: NewMediaRef[];
  replyTo?: { objectUri: string; actorUri: string; handle: string };
  /** a group she joined: the post goes to its members too */
  toGroup?: { actorUri: string; handle: string; private?: boolean } | null;
  /** her choice for this post; the default audience when absent */
  visibility?: Visibility;
  /** stories: how it looks */
  storyStyle?: StoryStyle | null;
  /** what it is written in; her last choice when absent */
  language?: string | null;
  /** from the post form: the same key again is the same post */
  sentKey?: string | null;
};

/** Whether a post sent with this key is here already. */
export const wasSent = (key: string): boolean => db.prepare("SELECT 1 FROM posts WHERE sent_key = ?").get(key) !== undefined;

export function createPost(input: NewPost, publish = true): string {
  const id = newId();
  const now = new Date().toISOString();
  const chosen = normalizeLanguage(input.language);
  if (chosen) rememberPostLanguage(chosen);
  db.prepare(
    `INSERT INTO posts (id, kind, title, body, url, published_at, expires_at, in_reply_to, reply_to_actor, reply_to_handle, visibility, story_style, language, to_group, to_group_handle, to_group_private, sent_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.kind,
    input.title ?? null,
    input.body,
    input.url ?? null,
    publish ? now : null,
    input.kind === "story" ? new Date(Date.now() + 24 * 3600_000).toISOString() : null,
    input.replyTo?.objectUri ?? null,
    input.replyTo?.actorUri ?? null,
    input.replyTo?.handle ?? null,
    input.toGroup ? (input.toGroup.private ? "private" : "public") : visibilityForNewPost(input.visibility),
    input.kind === "story" && input.storyStyle ? JSON.stringify(input.storyStyle) : null,
    chosen ?? defaultPostLanguage(),
    input.toGroup?.actorUri ?? null,
    input.toGroup?.handle ?? null,
    input.toGroup?.private ? "1" : null,
    input.sentKey ?? null,
  );
  // Attach previously uploaded media by id (uploaded before the post existed).
  for (const [i, m] of (input.media ?? []).entries()) {
    db.prepare(
      "UPDATE media SET post_id = ?, position = ?, alt_text = COALESCE(?, alt_text), width = COALESCE(?, width), height = COALESCE(?, height) WHERE id = ? AND post_id IS NULL",
    ).run(id, i + 1, m.alt_text ?? null, m.width ?? null, m.height ?? null, m.id);
  }
  return id;
}

/**
 * A post from another service (lib/importing), with the date it had there.
 * It is only saved: nothing goes to followers.
 */
export function importPost(
  post: {
    kind: "note" | "photo" | "video";
    body: string;
    publishedAt: string;
    visibility: Visibility;
    language: string | null;
    /** hers alone, until she publishes it from her archive (lib/archive.ts) */
    archived?: boolean;
    /** the post of hers it continues, when that one came along too */
    follows: string | null;
    media: { id: string; alt_text: string | null; width: number | null; height: number | null }[];
  },
  /** saved together with the post, or not at all */
  alongside: (id: string) => void,
): string {
  const id = newId();
  transaction(() => {
    db.prepare(
      `INSERT INTO posts (id, kind, body, published_at, archived_at, created_at, visibility, language, in_reply_to, reply_to_handle)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, post.kind, post.body, post.archived ? null : post.publishedAt, post.archived ? new Date().toISOString() : null, post.publishedAt, post.archived ? "private" : post.visibility, post.language, post.follows ? `/posts/${post.follows}` : null, post.follows ? "an earlier post" : null);
    const attach = db.prepare("UPDATE media SET post_id = ?, position = ?, alt_text = ?, width = COALESCE(?, width), height = COALESCE(?, height) WHERE id = ? AND post_id IS NULL");
    for (const [i, m] of post.media.entries()) attach.run(id, i + 1, m.alt_text, m.width, m.height, m.id);
    alongside(id);
  });
  return id;
}

export const FEED_LIMIT = 50;

/**
 * Her archive. `visitor`: what the open web may see — published, public,
 * never stories (followers only) and never followers-only posts.
 */
export function listPostsPaged(
  kind?: string,
  limit = FEED_LIMIT,
  { visitor = false }: { visitor?: boolean } = {},
): { posts: Post[]; hasMore: boolean } {
  let where: string;
  const params: string[] = [];
  if (visitor) {
    where = "kind != 'story' AND visibility = 'public' AND published_at IS NOT NULL";
    if (kind && kind !== "all") {
      const only = ofKind(kind);
      where += ` AND ${only.sql}`;
      params.push(...only.params);
    }
  } else if (kind && kind !== "all") {
    if (kind === "story") {
      where = STORY_VISIBLE;
    } else {
      const only = ofKind(kind);
      where = only.sql;
      params.push(...only.params);
    }
  } else {
    where = "kind != 'story'";
  }
  // article drafts live in /write, not on her profile
  if (!visitor) where = `(${where}) AND NOT (kind = 'article' AND published_at IS NULL)`;
  where = `(${where}) AND ${LISTED}`;
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM posts p WHERE ${where}`).get(...params) as { n: number }).n;
  const rows = db
    .prepare(
      `SELECT p.* FROM posts p WHERE ${where}
       ORDER BY COALESCE(p.published_at, p.created_at) DESC, p.id DESC
       LIMIT ?`,
    )
    .all(...params, limit) as Record<string, unknown>[];
  return { posts: rows.map(withMedia), hasMore: total > limit };
}

/** Her published posts with a hashtag (a tagKey), newest first. Same rules for visitors as listPostsPaged. */
export function listPostsTagged(key: string, { visitor = false, limit = 100 }: { visitor?: boolean; limit?: number } = {}): Post[] {
  const rows = db
    .prepare(
      `SELECT p.* FROM posts p
       WHERE kind != 'story' AND published_at IS NOT NULL AND ${LISTED} ${visitor ? "AND visibility = 'public'" : ""}
         AND instr(body, '#') > 0 AND has_tag(body, ?)
       ORDER BY published_at DESC, p.id DESC LIMIT ?`,
    )
    .all(key, limit) as Record<string, unknown>[];
  return rows.map(withMedia);
}

/** Her newest public posts of one kind, for other Publiks (lib/page-card.ts). */
export function newestIds(kind: string, limit: number): string[] {
  const only = ofKind(kind);
  const rows = db
    .prepare(
      `SELECT p.id FROM posts p WHERE ${only.sql} AND visibility = 'public' AND published_at IS NOT NULL AND in_reply_to IS NULL
       ORDER BY published_at DESC LIMIT ?`,
    )
    .all(...only.params, limit) as { id: string }[];
  return rows.map((r) => r.id);
}

/** The reels after the one given, in the order of the Reels tab. Same rules for visitors as listPostsPaged. */
export function listReelsBefore(
  last: { at: string; id: string },
  { visitor = false, limit = FEED_LIMIT }: { visitor?: boolean; limit?: number } = {},
): { posts: Post[]; hasMore: boolean } {
  const key = "COALESCE(p.published_at, p.created_at)";
  const rows = db
    .prepare(
      `SELECT p.* FROM posts p
       WHERE ${ofKind("reel").sql} AND ${LISTED} ${visitor ? "AND visibility = 'public' AND published_at IS NOT NULL" : ""}
         AND (${key} < ? OR (${key} = ? AND p.id < ?))
       ORDER BY ${key} DESC, p.id DESC LIMIT ?`,
    )
    .all(last.at, last.at, last.id, limit + 1) as Record<string, unknown>[];
  return { posts: rows.slice(0, limit).map(withMedia), hasMore: rows.length > limit };
}

/**
 * One page of her archive for the native app's feed, strictly older than
 * `cursor` (a COALESCE(published_at, created_at) value handed out by the
 * previous page; undefined = the first page). Same WHERE rules as the
 * signed-in listPostsPaged: drafts and stories stay out. Fetches limit+1 rows
 * so hasMore is exact.
 */
export function listPostsOlder(
  kind?: string,
  cursor?: string,
  limit = FEED_LIMIT,
  { reelsApart = false }: { reelsApart?: boolean } = {},
): { posts: Post[]; hasMore: boolean; nextCursor: string | null } {
  let where: string;
  const params: string[] = [];
  if (kind && kind !== "all") {
    if (kind === "story") {
      where = STORY_VISIBLE;
    } else {
      const only = reelsApart ? ofKind(kind) : { sql: "kind = ?", params: [kind] };
      where = only.sql;
      params.push(...only.params);
    }
  } else {
    where = "kind != 'story'";
  }
  // article drafts live in /write, not on her profile
  where = `(${where}) AND NOT (kind = 'article' AND published_at IS NULL) AND ${LISTED}`;
  const key = "COALESCE(p.published_at, p.created_at)";
  if (cursor) {
    where += ` AND ${key} < ?`;
    params.push(cursor);
  }
  const rows = db
    .prepare(`SELECT p.* FROM posts p WHERE ${where} ORDER BY ${key} DESC LIMIT ?`)
    .all(...params, limit + 1) as Record<string, unknown>[];
  const hasMore = rows.length > limit;
  const page = (hasMore ? rows.slice(0, limit) : rows).map(withMedia);
  const last = page[page.length - 1];
  return {
    posts: page,
    hasMore,
    nextCursor: last ? String(last.published_at ?? last.created_at) : null,
  };
}

/** Remove a post and its media rows + files (undo). */
/**
 * Replace a post's text (body, and title for articles). Media, kind, URL
 * and publish time never change. Returns false for unknown posts.
 */
export function updatePostText(id: string, text: { body: string; title?: string | null }, now = new Date()): boolean {
  const result = db
    .prepare("UPDATE posts SET body = ?, title = COALESCE(?, title), edited_at = ? WHERE id = ?")
    .run(text.body, text.title ?? null, now.toISOString(), id);
  return Number(result.changes) > 0;
}

export function deletePostRows(id: string): void {
  const media = db.prepare("SELECT id, path FROM media WHERE post_id = ?").all(id) as { id: string; path: string }[];
  for (const m of media) {
    try {
      unlinkMediaFile(m.path);
    } catch {
      // a missing file should not block the delete
    }
  }
  // nothing may publish or email it later (lib/schedule.ts, lib/email/mailings.ts)
  db.prepare("DELETE FROM article_schedule WHERE post_id = ?").run(id);
  db.prepare("UPDATE email_mailings SET state = 'cancelled', problem = NULL WHERE post_id = ? AND state IN ('waiting', 'held')").run(id);
  // a reply answered in this episode is waiting for an answer again
  db.prepare("UPDATE kept_replies SET answered_in = NULL, answered_at = NULL WHERE answered_in = ?").run(id);
  deletePicks(id);
  db.prepare("DELETE FROM episodes WHERE post_id = ?").run(id);
  db.prepare("DELETE FROM listener_questions WHERE post_id = ?").run(id);
  db.prepare("DELETE FROM media WHERE post_id = ?").run(id);
  db.prepare("DELETE FROM posts WHERE id = ?").run(id);
}

function unlinkMediaFile(pathValue: string): void {
  if (!pathValue.startsWith("/api/media/")) return; // seed rows use data URIs
  const dir = UPLOAD_DIR;
  const base = path.basename(pathValue);
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name.startsWith(base + ".") || name.startsWith(`${base}-original.`)) unlinkSync(path.join(dir, name));
  }
}

/** A post of hers by its public /posts/{id} URL (threading lookups). */
export function getPostByUrl(uri: string): Post | null {
  const m = /\/posts\/([a-f0-9]{1,12})$/.exec(uri);
  return m ? getPost(m[1]) : null;
}

export function updateDeliveryState(postId: string, state: "ok" | "failed"): void {
  db.prepare("UPDATE posts SET delivery_state = ? WHERE id = ?").run(state, postId);
}

export function countPosts(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM posts WHERE archived_at IS NULL").get() as { n: number }).n;
}

/**
 * Posts per format for the archive tabs ("Everything 48 · Notes 31 …"),
 * counting exactly what that reader's archive lists: visitors see
 * published public posts, she also sees followers-only ones; never
 * stories or unpublished drafts. Reels are counted apart from videos.
 */
export function countsByKind({ visitor = false }: { visitor?: boolean } = {}): Record<string, number> {
  const where = visitor
    ? "kind != 'story' AND visibility = 'public' AND published_at IS NOT NULL"
    : "kind != 'story' AND NOT (kind = 'article' AND published_at IS NULL)";
  const rows = db.prepare(`SELECT CASE WHEN kind = 'video' AND ${IS_REEL} THEN 'reel' ELSE kind END AS tab, COUNT(*) AS n FROM posts p WHERE (${where}) AND ${LISTED} GROUP BY tab`).all() as { tab: string; n: number }[];
  const out: Record<string, number> = { all: 0 };
  for (const r of rows) {
    out[r.tab] = Number(r.n);
    out.all += Number(r.n);
  }
  return out;
}

/** When her archive starts ("since March"): the first published, non-story post. */
/** Something on her page is for everyone. Asked on every request (proxy.ts), so it stops at the first one. */
export const hasOpenPost = (): boolean =>
  db.prepare(`SELECT 1 FROM posts WHERE kind != 'story' AND visibility = 'public' AND published_at IS NOT NULL AND ${LISTED} LIMIT 1`).get() !== undefined;

/** How many published posts on her page are for everyone, and how many for followers. */
export function countOpenAndClosed(): { open: number; closed: number } {
  return db
    .prepare(
      `SELECT count(*) FILTER (WHERE visibility = 'public') AS open, count(*) FILTER (WHERE visibility = 'private') AS closed
       FROM posts WHERE kind != 'story' AND published_at IS NOT NULL AND ${LISTED}`,
    )
    .get() as { open: number; closed: number };
}

export function firstPostAt({ visitor = false }: { visitor?: boolean } = {}): string | null {
  const where = visitor ? "kind != 'story' AND visibility = 'public' AND published_at IS NOT NULL" : "kind != 'story' AND published_at IS NOT NULL";
  const row = db.prepare(`SELECT MIN(published_at) AS t FROM posts WHERE (${where}) AND ${LISTED}`).get() as { t: string | null };
  return row.t;
}
