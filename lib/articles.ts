/**
 * Full articles written in Publik (the Substack-style long form). An
 * article is a `posts` row with kind 'article' and content_html set; a
 * link-out article (the older kind) has only a url and a teaser.
 *
 * The editor produces HTML, but nothing trusts it: every save runs it
 * through sanitizeArticleHtml, an allowlist of exactly what the editor
 * can make. That one clean HTML string then serves the reading page, the
 * fediverse Article, RSS and (later) email.
 *
 * `body` keeps a plain-text version, so cards, search and Activity
 * excerpts work unchanged.
 */
import sanitizeHtml from "sanitize-html";
import { linkSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { db, newId, transaction, UPLOAD_DIR } from "@/db/client";
import { newMediaId } from "@/lib/media-id";
import { defaultPostLanguage } from "@/lib/languages";
import { visibilityForNewPost, type Visibility } from "@/lib/privacy";
import { readingMinutesOfText } from "@/lib/posts";

export const TITLE_MAX = 200;
export const SUBTITLE_MAX = 300;
export const ARTICLE_MAX_CHARS = 400_000; // HTML; far past any real essay
const SLUG_MAX = 80;

/** Images in an article must be her own uploads, so no third party sees who reads. */
const OWN_MEDIA = /^\/api\/media\/[A-Za-z0-9_-]{1,64}$/;

export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "h2", "h3", "h4", "strong", "em", "s", "u", "code", "pre",
      "blockquote", "ul", "ol", "li", "a", "hr", "figure", "img", "figcaption",
    ],
    allowedAttributes: {
      // rel is always overwritten by the transform below
      a: ["href", "rel"],
      img: ["src", "alt", "title"],
      // image size in an article (components/article-image): only these values
      figure: ["data-size"],
      // a pull quote (her own line, set large) vs a plain quote
      blockquote: ["data-pull"],
      ol: ["start"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    // the title is the page's only h1
    transformTags: {
      h1: "h2",
      b: "strong",
      i: "em",
      strike: "s",
      del: "s",
      // only the sizes the editor makes; anything else means text width
      figure: (tagName, attribs) => ({
        tagName,
        attribs: (attribs["data-size"] === "wide" || attribs["data-size"] === "full"
          ? { "data-size": attribs["data-size"] }
          : {}) as Record<string, string>,
      }),
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, rel: "noopener noreferrer nofollow" },
      }),
      blockquote: (tagName, attribs) => ({
        tagName,
        attribs: (attribs["data-pull"] === "true" ? { "data-pull": "true" } : {}) as Record<string, string>,
      }),
    },
    exclusiveFilter: (frame) =>
      // images only from her own media; links need an address
      (frame.tag === "img" && !OWN_MEDIA.test(frame.attribs.src ?? "")) ||
      (frame.tag === "a" && !frame.attribs.href),
  })
    .replace(/<p>\s*<\/p>/g, "")
    .trim();
}

/**
 * Article HTML for readers elsewhere (fediverse, RSS, email): her own
 * addresses (/api/media/…, /a/…) become absolute. Protocol-relative and
 * external links are left alone.
 */
export function absoluteArticleHtml(html: string, origin: string): string {
  const base = origin.replace(/\/$/, "");
  return sanitizeArticleHtml(html).replace(/(src|href)="\/(?!\/)/g, `$1="${base}/`);
}

/** Plain text of article HTML: for cards, excerpts, reading time. */
export function textFromHtml(html: string): string {
  return sanitizeHtml(
    // blocks end with a blank line (paragraphs), a <br> with a line break
    html
      .replace(/<\/(p|h[1-6]|li|blockquote|pre|figcaption)>/gi, "$&\n\n")
      .replace(/<br\s*\/?>/gi, "$&\n"),
    { allowedTags: [], allowedAttributes: {} },
  )
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

export function readingMinutes(html: string): number {
  return readingMinutesOfText(textFromHtml(html));
}

/** "Owning the handle — part 2!" → "owning-the-handle-part-2" (å/ä/ö → a/a/o). */
export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[øØ]/g, "o")
    .replace(/[æÆ]/g, "ae")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");
  return slug || "article";
}

/** A free address: the slug, or slug-2, slug-3… if taken by another post. */
export function uniqueSlug(title: string, exceptId?: string): string {
  const base = slugify(title);
  const taken = db.prepare("SELECT 1 FROM posts WHERE slug = ? AND id IS NOT ?");
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, SLUG_MAX - String(n).length - 1)}-${n}`;
    if (!taken.get(candidate, exceptId ?? null)) return candidate;
  }
}

export type ArticleInput = {
  title: string;
  subtitle?: string | null;
  /** editor HTML; sanitized here */
  html: string;
  /** an uploaded image (media id) or null for none */
  coverId?: string | null;
};

export type ArticleError = "no-title" | "no-body" | "too-long" | "bad-cover" | "not-found" | "not-article";

/** Drafts may be just a title (autosave while writing); published articles need text. */
function hasBody(html: string, text: string): boolean {
  return text.length > 0 || /<img /.test(html);
}

function clean(
  input: ArticleInput,
  requireBody: boolean,
): { ok: true; title: string; subtitle: string | null; html: string; text: string } | { ok: false; error: ArticleError } {
  const title = input.title.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX);
  if (!title) return { ok: false, error: "no-title" };
  if (input.html.length > ARTICLE_MAX_CHARS) return { ok: false, error: "too-long" };
  const html = sanitizeArticleHtml(input.html);
  const text = textFromHtml(html);
  if (requireBody && !hasBody(html, text)) return { ok: false, error: "no-body" };
  const subtitle = input.subtitle?.replace(/\s+/g, " ").trim().slice(0, SUBTITLE_MAX) || null;
  return { ok: true, title, subtitle, html, text };
}

/** A cover must be an image upload that is unattached or already this article's. */
function coverOk(coverId: string, articleId: string | null): boolean {
  const row = db.prepare("SELECT mime, post_id FROM media WHERE id = ?").get(coverId) as
    | { mime: string; post_id: string | null }
    | undefined;
  return !!row && row.mime.startsWith("image/") && (row.post_id == null || row.post_id === articleId);
}

/**
 * Attach the cover and inline images to the article, so the media sweep
 * keeps them. Images it no longer uses (a replaced cover, a deleted
 * picture) are detached; the sweep removes them a day later like any
 * abandoned upload.
 */
function attachMedia(articleId: string, html: string, coverId: string | null) {
  const ids = [...html.matchAll(/src="\/api\/media\/([A-Za-z0-9_-]+)"/g)].map((m) => m[1]);
  if (coverId) ids.unshift(coverId);
  const used = [...new Set(ids)];
  db.prepare(
    `UPDATE media SET post_id = NULL WHERE post_id = ? AND id NOT IN (${used.map(() => "?").join(",") || "''"})`,
  ).run(articleId, ...used);
  // (post_id, position) is unique: park the current ones out of the way
  // first, or adding a cover in front of an image would collide
  db.prepare("UPDATE media SET position = -position WHERE post_id = ?").run(articleId);
  const attach = db.prepare("UPDATE media SET post_id = ?, position = ? WHERE id = ? AND (post_id IS NULL OR post_id = ?)");
  used.forEach((id, i) => attach.run(articleId, i + 1, id, articleId));
}

/** A new draft (unpublished). Returns its id. */
export function createArticleDraft(input: ArticleInput): { ok: true; id: string } | { ok: false; error: ArticleError } {
  const c = clean(input, false);
  if (!c.ok) return c;
  if (input.coverId && !coverOk(input.coverId, null)) return { ok: false, error: "bad-cover" };
  const id = newId();
  transaction(() => {
    db.prepare(
      `INSERT INTO posts (id, kind, title, subtitle, body, content_html, cover_media_id, visibility, language)
       VALUES (?, 'article', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, c.title, c.subtitle, c.text, c.html, input.coverId ?? null, visibilityForNewPost(), defaultPostLanguage());
    attachMedia(id, c.html, input.coverId ?? null);
  });
  return { ok: true, id };
}

/**
 * An essay from another service (lib/importing), with the date it had there.
 * It is only saved: nothing goes to followers, feeds or email. Without
 * `publishedAt` it is a draft, listed under the day it was written.
 */
export function importArticle(
  input: ArticleInput & { slug: string | null; publishedAt: string | null; writtenAt: string | null; visibility: Visibility; language: string | null },
  /** saved together with the essay, or not at all */
  alongside: (id: string) => void,
): { ok: true; id: string } | { ok: false; error: ArticleError } {
  const c = clean(input, input.publishedAt != null);
  if (!c.ok) return c;
  if (input.coverId && !coverOk(input.coverId, null)) return { ok: false, error: "bad-cover" };
  const id = newId();
  transaction(() => {
    db.prepare(
      `INSERT INTO posts (id, kind, title, subtitle, body, content_html, cover_media_id, slug, published_at, visibility, language, created_at)
       VALUES (?, 'article', ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))`,
    ).run(id, c.title, c.subtitle, c.text, c.html, input.coverId ?? null, input.publishedAt ? input.slug : null, input.publishedAt, input.visibility, input.language, input.writtenAt);
    attachMedia(id, c.html, input.coverId ?? null);
    alongside(id);
  });
  return { ok: true, id };
}

/**
 * Save changes to a draft or a published article. A published article
 * keeps its address (links never break) and gets edited_at, which the
 * fediverse Update uses.
 */
export function updateArticle(
  id: string,
  input: ArticleInput,
  now = new Date(),
  /** a published article only: who sees it from now on; unchanged when absent */
  visibility?: Visibility,
): { ok: true; published: boolean } | { ok: false; error: ArticleError } {
  const row = db.prepare("SELECT kind, published_at FROM posts WHERE id = ?").get(id) as
    | { kind: string; published_at: string | null }
    | undefined;
  if (!row) return { ok: false, error: "not-found" };
  if (row.kind !== "article") return { ok: false, error: "not-article" };
  const published = row.published_at != null;
  const c = clean(input, published);
  if (!c.ok) return c;
  if (input.coverId && !coverOk(input.coverId, id)) return { ok: false, error: "bad-cover" };
  transaction(() => {
    db.prepare(
      `UPDATE posts SET title = ?, subtitle = ?, body = ?, content_html = ?, cover_media_id = ?,
         visibility = CASE WHEN published_at IS NOT NULL THEN COALESCE(?, visibility) ELSE visibility END,
         edited_at = CASE WHEN published_at IS NOT NULL THEN ? ELSE edited_at END
       WHERE id = ?`,
    ).run(c.title, c.subtitle, c.text, c.html, input.coverId ?? null, visibility ?? null, now.toISOString(), id);
    attachMedia(id, c.html, input.coverId ?? null);
  });
  return { ok: true, published };
}

/**
 * Give a published article a new id, keeping its address (/a/{slug}), date
 * and pictures. Going from everyone to followers only needs this: other
 * servers keep the audience a post arrived with, so an Update carrying the
 * full text would land in copies that are still public. The old id is
 * deleted out there instead, and servers never take a deleted id again.
 * Its pictures get new addresses too: the old ones were open to everyone.
 */
export function renewArticleId(id: string): string {
  const next = newId();
  const old: string[] = [];
  transaction(() => {
    // media rows point at the post: check them at COMMIT, not in between
    db.exec("PRAGMA defer_foreign_keys = ON");
    db.prepare("UPDATE posts SET id = ? WHERE id = ? AND kind = 'article'").run(next, id);
    db.prepare("UPDATE media SET post_id = ? WHERE post_id = ?").run(next, id);
    old.push(...renewMediaIds(next));
  });
  // the old addresses stop working once the new ones are saved
  for (const file of old) rmSync(file, { force: true });
  return next;
}

/** New addresses for an essay's pictures. Returns the old files, to delete after COMMIT. */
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
    if (db.prepare("SELECT 1 FROM posts WHERE id != ? AND instr(content_html, ?) > 0").get(postId, `/api/media/${m.id}`)) continue;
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
      `UPDATE posts SET content_html = replace(content_html, ?, ?),
         cover_media_id = CASE WHEN cover_media_id = ? THEN ? ELSE cover_media_id END
       WHERE id = ?`,
    ).run(`/api/media/${m.id}"`, `/api/media/${next}"`, m.id, next, postId);
  }
  return old;
}

/** Publish a draft: it gets its address and a date. Idempotent for published articles. */
export function publishArticle(
  id: string,
  now = new Date(),
  visibility?: Visibility,
): { ok: true; slug: string } | { ok: false; error: ArticleError } {
  const row = db.prepare("SELECT kind, title, slug, published_at, content_html FROM posts WHERE id = ?").get(id) as
    | { kind: string; title: string | null; slug: string | null; published_at: string | null; content_html: string | null }
    | undefined;
  if (!row) return { ok: false, error: "not-found" };
  if (row.kind !== "article" || row.content_html == null) return { ok: false, error: "not-article" };
  if (row.published_at && row.slug) return { ok: true, slug: row.slug };
  if (!hasBody(row.content_html, textFromHtml(row.content_html))) return { ok: false, error: "no-body" };
  const slug = row.slug ?? uniqueSlug(row.title ?? "article", id);
  // the audience is decided now, not when the draft was started
  db.prepare("UPDATE posts SET slug = ?, published_at = COALESCE(published_at, ?), visibility = ? WHERE id = ?").run(
    slug,
    now.toISOString(),
    visibilityForNewPost(visibility),
    id,
  );
  return { ok: true, slug };
}

export type ArticleRow = {
  id: string;
  title: string;
  subtitle: string | null;
  content_html: string;
  slug: string | null;
  cover_media_id: string | null;
  published_at: string | null;
  edited_at: string | null;
  created_at: string;
  visibility: "public" | "private";
};

function toArticle(row: Record<string, unknown> | undefined): ArticleRow | null {
  if (!row || row.content_html == null) return null;
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    subtitle: (row.subtitle as string | null) ?? null,
    content_html: String(row.content_html),
    slug: (row.slug as string | null) ?? null,
    cover_media_id: (row.cover_media_id as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    edited_at: (row.edited_at as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
    visibility: row.visibility === "private" ? "private" : "public",
  };
}

export function getArticle(id: string): ArticleRow | null {
  return toArticle(db.prepare("SELECT * FROM posts WHERE id = ? AND kind = 'article'").get(id) as Record<string, unknown> | undefined);
}

/** A published article by its address. */
export function getArticleBySlug(slug: string): ArticleRow | null {
  return toArticle(
    db.prepare("SELECT * FROM posts WHERE slug = ? AND kind = 'article' AND published_at IS NOT NULL").get(slug) as
      | Record<string, unknown>
      | undefined,
  );
}

/** Her unpublished articles, last changed first (Manage > Essays). */
export function listArticleDrafts(): ArticleRow[] {
  return (
    db
      .prepare("SELECT * FROM posts WHERE kind = 'article' AND content_html IS NOT NULL AND published_at IS NULL ORDER BY COALESCE(edited_at, created_at) DESC")
      .all() as Record<string, unknown>[]
  )
    .map(toArticle)
    .filter((a): a is ArticleRow => a != null);
}

/** How many essays wait unpublished, planned ones included. */
export function countArticleDrafts(): number {
  return Number((db.prepare("SELECT COUNT(*) AS n FROM posts WHERE kind = 'article' AND content_html IS NOT NULL AND published_at IS NULL").get() as { n: number }).n);
}

/** Her published public articles, newest first (RSS). Followers-only ones never leave. */
export function listPublicArticles(limit = 20): ArticleRow[] {
  return (
    db
      .prepare(
        `SELECT * FROM posts WHERE kind = 'article' AND content_html IS NOT NULL AND published_at IS NOT NULL
           AND slug IS NOT NULL AND visibility = 'public' ORDER BY published_at DESC LIMIT ?`,
      )
      .all(limit) as Record<string, unknown>[]
  )
    .map(toArticle)
    .filter((a): a is ArticleRow => a != null);
}
