/**
 * Reposting someone with a comment: a quote (FEP-044f, as Mastodon has it).
 *
 * The person quoted decides. Their post says who may quote it; her server
 * asks theirs (QuoteRequest), and a yes comes with a stamp, an address at
 * their server that says so. Only then does her post show theirs. Until
 * then, and after a no, it shows a link. Quoting herself needs no asking.
 *
 * The other way round, anyone may quote her public posts: their request is
 * answered with a stamp of hers (served at /quotes/{id}), unless she blocked
 * them. In her feed, other people's quotes show the quoted post only once its
 * stamp has been checked.
 *
 * This file keeps the records and reads the stored posts. The federation
 * itself is lib/quote-exchange and federation/index.
 */
import { db, newId, setUpTables } from "@/db/client";
import { fetchActorCards, knownPerson } from "@/lib/actor-cards";
import { audienceOf, isPublicObject } from "@/lib/addressing";
import { hostOf } from "@/lib/authorship";
import { mediaFromJson } from "@/lib/attachments";
import { config } from "@/lib/config";
import { authorOf, storedObjectJson } from "@/lib/interactions";
import { forgetPost } from "@/lib/picks";
import { getPost, type Post } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { quotedName, withoutQuoteLine, type OwnQuote, type QuoteCard } from "@/lib/quote-card";
import { warningOf } from "@/lib/sensitive";
import { articleOf, articleSummary, type StreamRow } from "@/lib/social";
import { stripHtml } from "@/lib/text";

setUpTables(() => {
  db.exec(`
-- posts of hers that quote someone
CREATE TABLE IF NOT EXISTS quotes (
  post_id      TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  quoted_uri   TEXT NOT NULL,
  author_uri   TEXT NOT NULL,
  card_json    TEXT NOT NULL,
  -- 'asked' waiting for their yes · 'allowed' · 'refused' (or taken back)
  state        TEXT NOT NULL,
  request_id   TEXT NOT NULL UNIQUE,
  -- when the question left; NULL while their server can't be reached
  asked_at     TEXT,
  stamp        TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
-- yeses she gave: someone's post may quote one of hers
CREATE TABLE IF NOT EXISTS quote_stamps (
  id           TEXT PRIMARY KEY,
  post_id      TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  quoting_uri  TEXT NOT NULL UNIQUE,
  actor_uri    TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
-- quotes by others, in her feed; no card: not allowed, or not found
CREATE TABLE IF NOT EXISTS seen_quotes (
  object_uri   TEXT PRIMARY KEY,
  quoted_uri   TEXT NOT NULL,
  author_uri   TEXT,
  stamp        TEXT,
  card_json    TEXT,
  checked_at   TEXT NOT NULL
);
`);
});

const TEXT_MAX = 600;
const HOUR = 3_600_000;
/** a quote that couldn't be shown is looked at again after this long, one that could now and then (its writer may take the yes back) */
const TRY_AGAIN = 6 * HOUR;
const CHECK_AGAIN = 7 * 24 * HOUR;

type Json = Record<string, unknown>;
const parse = (json: string | null | undefined): Json | null => {
  try {
    const o = JSON.parse(json ?? "null");
    return o && typeof o === "object" ? o : null;
  } catch {
    return null;
  }
};
/** one or several addresses, written as strings or as {id} */
function uris(value: unknown): string[] {
  return (Array.isArray(value) ? value : [value]).flatMap((v) => (typeof v === "string" ? v : v && typeof v === "object" && typeof (v as Json).id === "string" ? ((v as Json).id as string) : []));
}

/* ---------- reading a stored post ---------- */

export type MayQuote = "yes" | "ask" | "no" | "unknown";

/** What a post says about quoting it. "ask": its writer decides each time, or only some people may. "unknown": its server says nothing. */
export function mayQuote(objectUri: string): MayQuote {
  const json = storedObjectJson(objectUri)?.json;
  if (!isPublicObject(json)) return "no";
  const post = parse(json) ?? {};
  const policy = (post.interactionPolicy ?? post["gts:interactionPolicy"]) as Json | undefined;
  const rule = (policy?.canQuote ?? policy?.["gts:canQuote"]) as Json | undefined;
  if (!rule) return "unknown";
  const says = (key: string) => uris(rule[key] ?? rule[`gts:${key}`]);
  const everyone = (list: string[]) => audienceOf({ to: list }).some((u) => /(^|#|:)Public$/.test(u));
  const me = `${config.origin.replace(/\/$/, "")}/users/${config.handle}`;
  if (everyone(says("automaticApproval")) || says("automaticApproval").includes(me)) return "yes";
  const author = authorOf(objectUri);
  // naming only the writer is how a post says "nobody"
  return [...says("automaticApproval"), ...says("manualApproval")].some((u) => u !== author) ? "ask" : "no";
}

/** The post another one quotes, and the stamp it says it has. */
export function quoteIn(objectJson: string | null | undefined): { quoted: string; stamp: string | null } | null {
  const post = parse(objectJson);
  if (!post) return null;
  const first = (...keys: string[]) => keys.flatMap((k) => uris(post[k])).find((u) => /^https?:\/\//.test(u));
  const quoted = first("quote", "https://w3id.org/fep/044f#quote", "quoteUrl", "as:quoteUrl", "quoteUri", "_misskey_quote");
  return quoted ? { quoted, stamp: first("quoteAuthorization", "https://w3id.org/fep/044f#quoteAuthorization") ?? null } : null;
}

/** A post by someone else as a card, from its own JSON. */
export function cardFrom(uri: string, authorUri: string, objectJson: string): QuoteCard {
  const post = parse(objectJson) ?? {};
  const article = articleOf(objectJson);
  const content = typeof post.content === "string" ? post.content : typeof post.name === "string" ? post.name : "";
  const warning = warningOf(objectJson, typeof post.summary === "string" ? post.summary : null);
  const media = warning ? [] : mediaFromJson(objectJson);
  const video = media.find((m) => m.type === "video");
  const picture = media.find((m) => m.type === "image");
  const links = [post.url].flat().map((u) => (typeof u === "string" ? u : (u as Json | null)?.href));
  const text = warning ? `Content warning: ${warning}` : article ? (articleSummary(objectJson) ?? stripHtml(content)) : withoutQuoteLine(stripHtml(content));
  return {
    uri,
    url: links.find((u): u is string => typeof u === "string" && /^https?:\/\//.test(u)) ?? uri,
    author: { uri: authorUri, ...knownPerson(authorUri) },
    title: article?.title ?? null,
    text: text.trim().slice(0, TEXT_MAX) || null,
    image: article?.image && !warning ? { url: article.image, alt: null, video: false } : picture ? { url: picture.url, alt: picture.alt ?? null, video: Boolean(video) } : null,
  };
}

const ownPost = (uri: string): Post | null => {
  const base = `${config.origin.replace(/\/$/, "")}/posts/`;
  const post = uri.startsWith(base) ? getPost(uri.slice(base.length)) : null;
  return post && quotable(post) ? post : null;
};

/** Hers to be quoted: out, public, and not written for a group. */
export function quotable(post: Post): boolean {
  return post.published_at != null && post.visibility === "public" && post.kind !== "story" && !post.to_group_private;
}

function cardFromOwn(post: Post): QuoteCard {
  const origin = config.origin.replace(/\/$/, "");
  const profile = getProfile();
  const uri = `${origin}/posts/${post.id}`;
  const picture = post.cover ?? post.media.find((m) => m.media_type !== "video") ?? null;
  return {
    uri,
    url: post.full_article && post.slug ? `${origin}/a/${post.slug}` : uri,
    author: { uri: `${origin}/users/${config.handle}`, name: profile.name || null, handle: config.displayHandle, avatar: profile.avatarUrl ?? null },
    title: post.title ?? null,
    text: (post.subtitle ?? post.body).slice(0, TEXT_MAX) || null,
    image: picture ? { url: picture.path, alt: picture.alt_text ?? null, video: post.kind === "video" } : null,
  };
}

/** What she is about to quote, for the post box. Null when the post isn't known here. */
export function quoteToWrite(uri: string): { card: QuoteCard; may: MayQuote } | null {
  const own = ownPost(uri);
  if (own) return { card: cardFromOwn(own), may: "yes" };
  const author = authorOf(uri);
  const json = storedObjectJson(uri)?.json;
  if (!author || !json) return null;
  return { card: cardFrom(uri, author, json), may: mayQuote(uri) };
}

/* ---------- her quotes ---------- */

export type QuoteRow = { post_id: string; quoted_uri: string; author_uri: string; card_json: string; state: "asked" | "allowed" | "refused"; request_id: string; stamp: string | null };

/** Remembers that a post of hers quotes another. False when it can't be quoted: the caller sends a link instead. */
export function startQuote(postId: string, uri: string): boolean {
  const quote = quoteToWrite(uri);
  if (!quote || quote.may === "no" || quote.may === "unknown") return false;
  const own = ownPost(uri) != null;
  const origin = config.origin.replace(/\/$/, "");
  db.prepare("INSERT INTO quotes (post_id, quoted_uri, author_uri, card_json, state, request_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    postId,
    uri,
    quote.card.author.uri,
    JSON.stringify(quote.card),
    own ? "allowed" : "asked",
    `${origin}/users/${config.handle}#quote-requests/${newId()}`,
  );
  return true;
}

export function quoteOf(postId: string): QuoteRow | null {
  return (db.prepare("SELECT post_id, quoted_uri, author_uri, card_json, state, request_id, stamp FROM quotes WHERE post_id = ?").get(postId) as QuoteRow | undefined) ?? null;
}

export function markAsked(postId: string): void {
  db.prepare("UPDATE quotes SET asked_at = ? WHERE post_id = ?").run(new Date().toISOString(), postId);
}

/** Quotes whose question never left, from the last days. */
export function unasked(): QuoteRow[] {
  return db
    .prepare("SELECT post_id, quoted_uri, author_uri, card_json, state, request_id, stamp FROM quotes WHERE state = 'asked' AND asked_at IS NULL AND created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-3 days') LIMIT 5")
    .all() as QuoteRow[];
}

/** How her quote stands on her own pages. */
export function ownQuote(postId: string): OwnQuote | null {
  const row = quoteOf(postId);
  if (!row) return null;
  const card = JSON.parse(row.card_json) as QuoteCard;
  // a name or picture that wasn't known when she wrote it may be by now
  const author = card.author.name && card.author.avatar ? card.author : { ...card.author, ...Object.fromEntries(Object.entries(knownPerson(card.author.uri)).filter(([, v]) => v)) };
  const shown = row.state === "allowed" && !(isOwn(row) && !ownPost(row.quoted_uri));
  return { card: shown ? { ...card, author } : null, url: card.url, waitingFor: row.state === "asked" ? quotedName(author) : null };
}

const isOwn = (row: QuoteRow) => row.author_uri === `${config.origin.replace(/\/$/, "")}/users/${config.handle}`;

/** Their answer to a request of hers. Only the person asked can give it. Returns her post's id when something changed. */
export function answerQuote(requestId: string | null | undefined, from: string, stamp: string | null): string | null {
  if (!requestId) return null;
  const row = db.prepare("SELECT post_id, state FROM quotes WHERE request_id = ? AND author_uri = ?").get(requestId, from) as { post_id: string; state: string } | undefined;
  if (!row) return null;
  const state = stamp && hostOf(stamp) === hostOf(from) ? "allowed" : "refused";
  if (row.state === state) return null;
  db.prepare("UPDATE quotes SET state = ?, stamp = ? WHERE post_id = ?").run(state, state === "allowed" ? stamp : null, row.post_id);
  return row.post_id;
}

/**
 * Something of theirs is gone: a stamp (they took their yes back) or the
 * quoted post itself. Their words leave her post and her feed. Returns the
 * posts of hers to send again.
 */
export function quoteGone(uri: string, by: string): string[] {
  forgetPost(uri, by);
  db.prepare("UPDATE seen_quotes SET card_json = NULL, checked_at = ? WHERE author_uri = ? AND (stamp = ? OR quoted_uri = ?)").run(new Date().toISOString(), by, uri, uri);
  db.prepare("DELETE FROM seen_quotes WHERE object_uri = ?").run(uri);
  db.prepare("DELETE FROM quote_stamps WHERE quoting_uri = ? AND actor_uri = ?").run(uri, by);
  const hers = db.prepare("SELECT post_id FROM quotes WHERE author_uri = ? AND (stamp = ? OR quoted_uri = ?) AND state != 'refused'").all(by, uri, uri) as { post_id: string }[];
  for (const { post_id } of hers) db.prepare("UPDATE quotes SET state = 'refused', stamp = NULL WHERE post_id = ?").run(post_id);
  return hers.map((h) => h.post_id);
}

/* ---------- her yes to others ---------- */

/** A stamp for a post that wants to quote one of hers; the same one when it asks again. */
export function giveStamp(postId: string, quotingUri: string, actorUri: string): string {
  db.prepare("INSERT OR IGNORE INTO quote_stamps (id, post_id, quoting_uri, actor_uri) VALUES (?, ?, ?, ?)").run(newId(), postId, quotingUri, actorUri);
  return (db.prepare("SELECT id FROM quote_stamps WHERE quoting_uri = ?").get(quotingUri) as { id: string }).id;
}

export function stampById(id: string): { postId: string; quotingUri: string } | null {
  const row = db.prepare("SELECT post_id, quoting_uri FROM quote_stamps WHERE id = ?").get(id) as { post_id: string; quoting_uri: string } | undefined;
  const post = row && getPost(row.post_id);
  return row && post && quotable(post) ? { postId: row.post_id, quotingUri: row.quoting_uri } : null;
}

/** Whether she said yes to this post quoting that one of hers: its card, from her own copy. */
export function stampedCard(quotingUri: string, quotedUri: string): QuoteCard | null {
  const post = ownPost(quotedUri);
  const row = post && db.prepare("SELECT 1 FROM quote_stamps WHERE quoting_uri = ? AND post_id = ?").get(quotingUri, post.id);
  return post && row ? cardFromOwn(post) : null;
}

/* ---------- other people's quotes, in her feed ---------- */

export type QuoteToCheck = { object: string; author: string; quoted: string; stamp: string | null };

/** The rows of a feed with the quoted post on each one that has been checked; `missing` are still to be. */
export function withQuotes(rows: StreamRow[]): { rows: StreamRow[]; missing: QuoteToCheck[] } {
  const stored = db.prepare("SELECT object_json FROM inbox_items WHERE object_uri = ? AND object_json LIKE '%quote%' LIMIT 1");
  const onProfile = db.prepare("SELECT object_json FROM remote_objects WHERE object_uri = ? AND object_json LIKE '%quote%'");
  const seen = db.prepare("SELECT quoted_uri, stamp, card_json, checked_at FROM seen_quotes WHERE object_uri = ?");
  const missing: QuoteToCheck[] = [];
  const out = rows.map((row) => {
    const { item } = row;
    if (item.mine && item.object_uri) {
      const own = ownPost(item.object_uri);
      const quote = own && ownQuote(own.id)?.card;
      return quote ? { ...row, item: { ...item, quote } } : row;
    }
    if (!item.object_uri || item.blog || item.article) return row;
    const json = ((stored.get(item.object_uri) ?? onProfile.get(item.object_uri)) as { object_json: string } | undefined)?.object_json;
    if (!json) return row;
    // not shown, or taken back: what's left is a link, without the "RE:" before it
    const plain = { ...row, item: { ...item, content: item.content?.replace(/(^|\n)\s*RE:\s*(?=https?:)/i, "$1") ?? null } };
    const quote = quoteIn(json);
    if (!quote) return plain;
    const known = seen.get(item.object_uri) as { quoted_uri: string; stamp: string | null; card_json: string | null; checked_at: string } | undefined;
    const fresh = known && known.quoted_uri === quote.quoted && known.stamp === quote.stamp;
    if (!fresh || Date.now() - Date.parse(known.checked_at) > (known.card_json ? CHECK_AGAIN : TRY_AGAIN)) {
      const author = authorOf(item.object_uri);
      if (author) missing.push({ object: item.object_uri, author, ...quote });
    }
    if (!fresh || !known.card_json) return plain;
    const card = JSON.parse(known.card_json) as QuoteCard;
    return { ...row, item: { ...item, content: item.content && withoutQuoteLine(item.content), quote: card } };
  });
  return { rows: out, missing };
}

export function saveSeenQuote(q: QuoteToCheck, quotedAuthor: string | null, card: QuoteCard | null): void {
  db.prepare(
    `INSERT INTO seen_quotes (object_uri, quoted_uri, author_uri, stamp, card_json, checked_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(object_uri) DO UPDATE SET quoted_uri = excluded.quoted_uri, author_uri = excluded.author_uri, stamp = excluded.stamp,
       card_json = excluded.card_json, checked_at = excluded.checked_at`,
  ).run(q.object, q.quoted, quotedAuthor, q.stamp, card && JSON.stringify(card), new Date().toISOString());
}

export async function nameAuthor(uri: string): Promise<void> {
  await fetchActorCards([uri]).catch(() => 0);
}
