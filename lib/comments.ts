/**
 * Comments on her essays, beside the words they're about, and sentences that
 * readers send to a friend. Nobody needs an account. Someone new gives a name
 * and an email address, and a button in an email posts what they wrote. She
 * lets a person's first comment in; after that theirs show at once. A browser
 * that has confirmed once isn't asked again.
 *
 * Words from the part only supporters read stay behind it: those comments are
 * left out for everyone else, and such a sentence can't be sent.
 *
 * On a draft she shares (lib/shared-drafts) people with the link comment with
 * only a name, and nobody else ever sees those.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db, newId, setUpTables } from "@/db/client";
import { getArticle, textFromHtml, wholeHtml, type ArticleRow } from "@/lib/articles";
import { COMMENT_MAX, squeeze, type Commenter, type EssayComment, type SentLine } from "@/lib/comment-view";
import { answerMail, commentMail, friendMail, sendLineMail } from "@/lib/comment-mail";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { getsEmail } from "@/lib/email/domain";
import { fingerprint } from "@/lib/email/readers";
import { forgetPost } from "@/lib/picks";
import { mayVisit } from "@/lib/visitor-limit";

setUpTables(() => {
  db.exec(`
-- people who confirmed an address to comment or to send something
CREATE TABLE IF NOT EXISTS comment_people (
  id           TEXT PRIMARY KEY,
  email        TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  confirmed_at TEXT,
  -- she let their first comment in: the next ones show at once
  approved_at  TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE TABLE IF NOT EXISTS comment_sessions (
  token_hash   TEXT PRIMARY KEY,
  person_id    TEXT NOT NULL REFERENCES comment_people(id) ON DELETE CASCADE,
  expires_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS essay_comments (
  id           TEXT PRIMARY KEY,
  post_id      TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  -- NULL: hers, or someone's on a draft she shared
  person_id    TEXT REFERENCES comment_people(id) ON DELETE CASCADE,
  mine         INTEGER NOT NULL DEFAULT 0,
  draft        INTEGER NOT NULL DEFAULT 0,
  name         TEXT NOT NULL,
  quote        TEXT NOT NULL DEFAULT '',
  prefix       TEXT NOT NULL DEFAULT '',
  -- about words, or by someone, behind the supporters line
  behind       INTEGER NOT NULL DEFAULT 0,
  words        TEXT NOT NULL,
  may_quote    INTEGER NOT NULL DEFAULT 0,
  -- 'unconfirmed' until the button in the email · 'waiting' for her · 'shown'
  state        TEXT NOT NULL,
  token_hash   TEXT,
  answer       TEXT,
  answered_at  TEXT,
  read_at      TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS essay_comments_post ON essay_comments(post_id, state);
-- a sentence, or a whole essay, that a reader passed on
CREATE TABLE IF NOT EXISTS sent_lines (
  id           TEXT PRIMARY KEY,
  post_id      TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  quote        TEXT NOT NULL DEFAULT '',
  prefix       TEXT NOT NULL DEFAULT '',
  words        TEXT NOT NULL DEFAULT '',
  name         TEXT NOT NULL,
  -- by email: who sends it, and to whom until it has left
  person_id    TEXT REFERENCES comment_people(id) ON DELETE SET NULL,
  friend       TEXT,
  token_hash   TEXT,
  sent_at      TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
-- fingerprints of addresses that don't want letters from readers, or answers
CREATE TABLE IF NOT EXISTS no_more_letters (
  address      TEXT PRIMARY KEY,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
`);
});

const COOKIE = "publik_commenter";
const DAY = 24 * 60 * 60_000;
const SESSION_MS = 365 * DAY;
/** what nobody confirmed is deleted after this */
const UNCONFIRMED_MS = 7 * DAY;
/** letters one person may send friends in a day */
const FRIENDS_A_DAY = 5;
const LIMITS = { comment: { visitor: 12, hour: 120, day: 500 }, line: { visitor: 20, hour: 300, day: 2000 }, mail: { visitor: 5, hour: 60, day: 200 } };

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const token = () => randomBytes(24).toString("base64url");
const now = () => new Date().toISOString();
export const line = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
export const block = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "");
/** a name goes into subject lines and into other people's inboxes: no addresses in it */
export const nameOf = (value: unknown) => {
  const name = line(value, COMMENT_MAX.name).replace(/[<>"\\\u0000-\u001f]/g, "");
  return /https?:|www\.|\/|@/i.test(name) ? "" : name;
};

type Person = { id: string; email: string; name: string; approved_at: string | null };

/** Comments can be written by visitors: it takes an email to know who they are. */
export const commentsOpen = (article: ArticleRow): boolean => article.published_at != null && article.visibility === "public" && emailConnected();

/** Whoever confirmed an address in this browser, or null. */
export async function known(): Promise<Person | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  return (
    (db.prepare("SELECT p.id, p.email, p.name, p.approved_at FROM comment_sessions s JOIN comment_people p ON p.id = s.person_id WHERE s.token_hash = ? AND s.expires_at > ?").get(digest(value), now()) as Person | undefined) ??
    null
  );
}

export async function commenter(writer: boolean): Promise<Commenter> {
  if (writer) return { is: "writer" };
  const person = await known();
  return person ? { is: "known", name: person.name } : { is: "new" };
}

/** Only in a server action: it sets a cookie. */
export async function remember(person: string): Promise<void> {
  const value = token();
  db.prepare("DELETE FROM comment_sessions WHERE expires_at <= ?").run(now());
  db.prepare("INSERT INTO comment_sessions (token_hash, person_id, expires_at) VALUES (?, ?, ?)").run(digest(value), person, new Date(Date.now() + SESSION_MS).toISOString());
  (await cookies()).set(COOKIE, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_MS / 1000 });
}

export async function forgetCommenter(): Promise<void> {
  const jar = await cookies();
  const value = jar.get(COOKIE)?.value;
  if (value) db.prepare("DELETE FROM comment_sessions WHERE token_hash = ?").run(digest(value));
  jar.delete(COOKIE);
}

export function personFor(email: string, name: string): Person {
  db.prepare("INSERT INTO comment_people (id, email, name) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING").run(newId() + newId(), email, name);
  return db.prepare("SELECT id, email, name, approved_at FROM comment_people WHERE email = ?").get(email) as Person;
}

/* ---- the words it's about ---- */

export type Place = { quote: string; prefix: string; behind: boolean };

/** The marked words, if they are in the essay and this reader can see them. */
function placeIn(article: ArticleRow, whole: boolean, raw: { quote?: unknown; prefix?: unknown }): Place | null {
  const quote = line(raw.quote, COMMENT_MAX.quote);
  const prefix = line(raw.prefix, COMMENT_MAX.prefix);
  if (!quote) return { quote: "", prefix: "", behind: false };
  const wanted = squeeze(quote);
  if (squeeze(textFromHtml(article.content_html)).includes(wanted)) return { quote, prefix, behind: false };
  if (whole && article.rest_html != null && squeeze(textFromHtml(wholeHtml(article))).includes(wanted)) return { quote, prefix, behind: true };
  return null;
}

/* ---- comments ---- */

export type CommentAnswer = "shown" | "waiting" | "check" | "words" | "name" | "address" | "nomail" | "place" | "closed" | "wait" | "failed";
export type CommentInput = { quote?: string; prefix?: string; words: string; name?: string; email?: string; mayQuote?: boolean };

function insert(article: ArticleRow, place: Place, said: { words: string; name: string; person: string | null; mine: boolean; draft: boolean; mayQuote: boolean; state: string; token: string | null }): string {
  const id = newId() + newId();
  db.prepare(
    `INSERT INTO essay_comments (id, post_id, person_id, mine, draft, name, quote, prefix, behind, words, may_quote, state, token_hash, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, article.id, said.person, said.mine ? 1 : 0, said.draft ? 1 : 0, said.name, place.quote, place.prefix, place.behind ? 1 : 0, said.words, said.mayQuote ? 1 : 0, said.state, said.token, said.mine ? now() : null, now());
  return id;
}

/** Her own comment on her own essay, or on a draft she shares. */
export function writeAsWriter(article: ArticleRow, input: CommentInput, name: string, draft = false): CommentAnswer {
  const words = block(input.words, COMMENT_MAX.words);
  if (!words) return "words";
  const place = placeIn(article, true, input);
  if (!place) return "place";
  insert(article, place, { words, name, person: null, mine: true, draft, mayQuote: false, state: "shown", token: null });
  return "shown";
}

/** Someone with the link to a draft: a name is enough. */
export function writeOnDraft(article: ArticleRow, input: CommentInput, ip: string): CommentAnswer {
  const words = block(input.words, COMMENT_MAX.words);
  const name = nameOf(input.name);
  if (!words) return "words";
  if (!name) return "name";
  if (!mayVisit("comment", ip, LIMITS.comment)) return "wait";
  const place = placeIn(article, true, input);
  if (!place) return "place";
  insert(article, place, { words, name, person: null, mine: false, draft: true, mayQuote: false, state: "shown", token: null });
  return "shown";
}

/** A visitor's comment. `whole`: they can read the part for supporters. */
export async function writeComment(article: ArticleRow, input: CommentInput, whole: boolean, ip: string): Promise<CommentAnswer> {
  if (!commentsOpen(article)) return "closed";
  const words = block(input.words, COMMENT_MAX.words);
  if (!words) return "words";
  const found = placeIn(article, whole, input);
  if (!found) return "place";
  // about the whole of an essay they read as a supporter: it may tell what's in the rest
  const place = found.quote || article.rest_html == null || !whole ? found : { ...found, behind: true };
  if (!mayVisit("comment", ip, LIMITS.comment)) return "wait";

  const here = await known();
  if (here) {
    const state = here.approved_at ? "shown" : "waiting";
    insert(article, place, { words, name: here.name, person: here.id, mine: false, draft: false, mayQuote: input.mayQuote === true, state, token: null });
    return state;
  }
  const name = nameOf(input.name);
  if (!name) return "name";
  const email = cleanEmail(input.email ?? "");
  if (!email) return "address";
  if (!mayVisit("comment-mail", ip, LIMITS.mail)) return "wait";
  if (!(await getsEmail(email))) return "nomail";
  const person = personFor(email, name);
  // one address at a time: nobody's inbox is filled with these
  const open = (db.prepare("SELECT COUNT(*) AS n FROM essay_comments WHERE person_id = ? AND state = 'unconfirmed' AND created_at > ?").get(person.id, new Date(Date.now() - DAY).toISOString()) as { n: number }).n;
  if (open >= 3) return "wait";
  const secret = token();
  const id = insert(article, place, { words, name, person: person.id, mine: false, draft: false, mayQuote: input.mayQuote === true, state: "unconfirmed", token: digest(secret) });
  if (await commentMail(email, secret, article, { quote: place.quote, words })) return "check";
  db.prepare("DELETE FROM essay_comments WHERE id = ?").run(id);
  return "failed";
}

export type Confirmed = { state: "shown" | "waiting"; href: string };

/** The button behind the link in the email. Null when it's too old or made up. */
export async function confirmComment(secret: string): Promise<Confirmed | null> {
  const row = db
    .prepare("SELECT c.id, c.name, c.person_id, c.state, p.approved_at, a.slug FROM essay_comments c JOIN comment_people p ON p.id = c.person_id JOIN posts a ON a.id = c.post_id WHERE c.token_hash = ?")
    .get(digest(secret)) as { id: string; name: string; person_id: string; state: string; approved_at: string | null; slug: string | null } | undefined;
  if (!row) return null;
  const state = row.state === "unconfirmed" ? (row.approved_at ? "shown" : "waiting") : (row.state as "shown" | "waiting");
  if (row.state === "unconfirmed") {
    db.prepare("UPDATE essay_comments SET state = ? WHERE id = ?").run(state, row.id);
    db.prepare("UPDATE comment_people SET confirmed_at = COALESCE(confirmed_at, ?), name = ? WHERE id = ?").run(now(), row.name, row.person_id);
    await remember(row.person_id);
  }
  return { state, href: row.slug ? `/a/${row.slug}${state === "shown" ? `#c-${row.id}` : ""}` : "/" };
}

type Row = { id: string; quote: string; prefix: string; words: string; name: string; mine: number; at: string; answer: string | null; state: string; may_quote: number };
const COLUMNS = "id, quote, prefix, words, name, mine, created_at AS at, answer, state, may_quote";
const toView = (r: Row): EssayComment => ({ id: r.id, quote: r.quote, prefix: r.prefix, words: r.words, name: r.name, mine: r.mine === 1, at: r.at, answer: r.answer, waiting: r.state === "waiting", may_quote: r.may_quote === 1 });

/** An essay's comments, oldest first. She also sees those waiting for her. */
export function commentsOn(id: string, { writer, whole }: { writer: boolean; whole: boolean }): EssayComment[] {
  return (
    db
      .prepare(`SELECT ${COLUMNS} FROM essay_comments WHERE post_id = ? AND draft = 0 AND state IN ('shown'${writer ? ", 'waiting'" : ""})${whole ? "" : " AND behind = 0"} ORDER BY created_at, rowid`)
      .all(id) as Row[]
  ).map(toView);
}

export const commentsOnDraft = (id: string): EssayComment[] =>
  (db.prepare(`SELECT ${COLUMNS} FROM essay_comments WHERE post_id = ? AND draft = 1 ORDER BY created_at, rowid`).all(id) as Row[]).map(toView);

/* ---- hers to decide ---- */

export type CommentForHer = EssayComment & { post_id: string; title: string; slug: string | null; email: string | null; read_at: string | null; draft: boolean };

/** What's new to her: waiting for a yes, or shown (or written on a draft) since she last looked. */
export function newComments(): CommentForHer[] {
  return (
    db
      .prepare(
        `SELECT c.id, c.quote, c.prefix, c.words, c.name, c.mine, c.created_at AS at, c.answer, c.state, c.may_quote, c.post_id, c.read_at, c.draft, a.title, a.slug, p.email
           FROM essay_comments c JOIN posts a ON a.id = c.post_id LEFT JOIN comment_people p ON p.id = c.person_id
          WHERE c.mine = 0 AND (c.state = 'waiting' OR (c.state = 'shown' AND (c.read_at IS NULL OR c.read_at > ?)))
          ORDER BY c.created_at DESC LIMIT 100`,
      )
      .all(new Date(Date.now() - 3 * DAY).toISOString()) as (Row & { post_id: string; read_at: string | null; draft: number; title: string | null; slug: string | null; email: string | null })[]
  ).map((r) => ({ ...toView(r), post_id: r.post_id, title: r.title ?? "", slug: r.slug, email: r.email, read_at: r.read_at, draft: r.draft === 1 }));
}

export const countNewComments = (): number =>
  (db.prepare("SELECT COUNT(*) AS n FROM essay_comments WHERE mine = 0 AND (state = 'waiting' OR (state = 'shown' AND read_at IS NULL))").get() as { n: number }).n;

/** For "Download everything". */
export const allComments = (): Record<string, unknown>[] =>
  db.prepare(
    `SELECT a.title AS essay, a.slug, c.name, p.email, c.quote AS about, c.words, c.answer, c.state, c.draft = 1 AS onDraft, c.created_at AS at
       FROM essay_comments c JOIN posts a ON a.id = c.post_id LEFT JOIN comment_people p ON p.id = c.person_id WHERE c.state <> 'unconfirmed' ORDER BY c.created_at`,
  ).all() as Record<string, unknown>[];

/** She has seen them. Those waiting for an answer keep waiting. */
export const readComments = (): void => void db.prepare("UPDATE essay_comments SET read_at = ? WHERE read_at IS NULL AND state = 'shown'").run(now());

/** Yes to someone's first comment, and so to that person. */
export function letIn(id: string): void {
  const row = db.prepare("SELECT person_id FROM essay_comments WHERE id = ? AND state = 'waiting'").get(id) as { person_id: string | null } | undefined;
  if (!row?.person_id) return;
  db.prepare("UPDATE comment_people SET approved_at = COALESCE(approved_at, ?) WHERE id = ?").run(now(), row.person_id);
  db.prepare("UPDATE essay_comments SET state = 'shown', read_at = COALESCE(read_at, ?) WHERE person_id = ? AND state = 'waiting'").run(now(), row.person_id);
}

/** It's gone, and what the person writes next waits for her again. */
export function deleteComment(id: string): void {
  forgetPost(commentUri(id));
  const row = db.prepare("DELETE FROM essay_comments WHERE id = ? RETURNING person_id").get(id) as { person_id: string | null } | undefined;
  if (row?.person_id) db.prepare("UPDATE comment_people SET approved_at = NULL WHERE id = ?").run(row.person_id);
}

/** Her answer under a comment. The first one is emailed to whoever wrote it. */
export async function answerComment(id: string, raw: string): Promise<void> {
  const answer = block(raw, COMMENT_MAX.words) || null;
  const row = db
    .prepare("SELECT c.answer, c.answered_at, c.words, c.state, c.draft, c.post_id, p.email FROM essay_comments c LEFT JOIN comment_people p ON p.id = c.person_id WHERE c.id = ? AND c.mine = 0")
    .get(id) as { answer: string | null; answered_at: string | null; words: string; state: string; draft: number; post_id: string; email: string | null } | undefined;
  if (!row || row.state === "unconfirmed") return;
  if (row.state === "waiting" && answer) letIn(id);
  db.prepare("UPDATE essay_comments SET answer = ?, answered_at = COALESCE(answered_at, ?), read_at = COALESCE(read_at, ?) WHERE id = ?").run(answer, answer && now(), now(), id);
  const article = getArticle(row.post_id);
  if (answer && !row.answered_at && row.email && !row.draft && article && emailConnected() && !wantsNoMore(row.email)) await answerMail(row.email, article, { id, words: row.words, answer }, fingerprint(row.email));
}

/** What a newsletter knows a comment by. */
export const commentUri = (id: string): string => `${siteOrigin()}/comments/${id}`;

/** One comment for her newsletter: shown, and they said yes to it. */
export function commentToQuote(id: string): { quote: string; words: string; name: string; at: string; title: string; slug: string } | null {
  return (
    (db
      .prepare("SELECT c.quote, c.words, c.name, c.created_at AS at, a.title, a.slug FROM essay_comments c JOIN posts a ON a.id = c.post_id WHERE c.id = ? AND c.state = 'shown' AND c.draft = 0 AND c.behind = 0 AND c.may_quote = 1 AND a.visibility = 'public' AND a.slug IS NOT NULL")
      .get(id) as { quote: string; words: string; name: string; at: string; title: string; slug: string } | undefined) ?? null
  );
}

/* ---- a sentence for a friend ---- */

export type SendInput = { quote?: string; prefix?: string; words?: string; name?: string };
export type SendAnswer = { ok: true; href: string } | { ok: true; mail: "sent" | "check" } | { ok: false; error: "name" | "place" | "address" | "friend" | "nomail" | "links" | "wait" | "closed" | "failed" };

function keepLine(article: ArticleRow, place: Place, words: string, name: string, extra: { person?: string; friend?: string; token?: string } = {}): string {
  const id = token().slice(0, 14);
  db.prepare("INSERT INTO sent_lines (id, post_id, quote, prefix, words, name, person_id, friend, token_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    id, article.id, place.quote, place.prefix, words, name, extra.person ?? null, extra.friend ?? null, extra.token ?? null,
  );
  return id;
}

const lineHref = (article: ArticleRow, id: string) => `/a/${article.slug}?from=${id}`;

/** A sentence from the part for supporters stays there. */
function toSend(article: ArticleRow, input: SendInput): Place | null {
  const place = placeIn(article, false, input);
  return place && !place.behind ? place : null;
}

/** A link of their own to send any way they like. */
export async function lineLink(article: ArticleRow, input: SendInput, ip: string, writer: string | null): Promise<SendAnswer> {
  if (article.visibility !== "public" || !article.published_at || !article.slug) return { ok: false, error: "closed" };
  const place = toSend(article, input);
  if (!place) return { ok: false, error: "place" };
  const name = writer ?? (await known())?.name ?? nameOf(input.name);
  if (!name) return { ok: false, error: "name" };
  if (!mayVisit("line", ip, LIMITS.line)) return { ok: false, error: "wait" };
  return { ok: true, href: lineHref(article, keepLine(article, place, block(input.words, 500), name)) };
}

/** By email, to one friend. Someone new confirms their own address first; the letter leaves when they do. */
export async function mailFriend(article: ArticleRow, input: SendInput & { email?: string; friend: string }, ip: string): Promise<SendAnswer> {
  if (!commentsOpen(article) || !article.slug) return { ok: false, error: "closed" };
  const place = toSend(article, input);
  if (!place) return { ok: false, error: "place" };
  const friend = cleanEmail(input.friend);
  if (!friend) return { ok: false, error: "friend" };
  const here = await known();
  const name = here?.name ?? nameOf(input.name);
  if (!name) return { ok: false, error: "name" };
  const email = here?.email ?? cleanEmail(input.email ?? "");
  if (!email) return { ok: false, error: "address" };
  if (!mayVisit("friend-mail", ip, LIMITS.mail)) return { ok: false, error: "wait" };
  if (!(await getsEmail(friend)) || (!here && !(await getsEmail(email)))) return { ok: false, error: "nomail" };
  const person = here ?? personFor(email, name);
  const today = (db.prepare("SELECT COUNT(*) AS n FROM sent_lines WHERE person_id = ? AND created_at > ?").get(person.id, new Date(Date.now() - DAY).toISOString()) as { n: number }).n;
  if (today >= FRIENDS_A_DAY) return { ok: false, error: "wait" };
  const words = block(input.words, 500);
  // a letter to a stranger, in her name: the only link in it is the essay
  if (/https?:|www\.|[a-z0-9-]+\.(?:com|net|org|io|ru|info|xyz|top)\b/i.test(words)) return { ok: false, error: "links" };
  if (here) {
    const id = keepLine(article, place, words, name, { person: person.id, friend });
    return (await deliver(id)) ? { ok: true, mail: "sent" } : { ok: false, error: "failed" };
  }
  const secret = token();
  const id = keepLine(article, place, words, name, { person: person.id, friend, token: digest(secret) });
  if (await sendLineMail(email, secret, article, friend, words)) return { ok: true, mail: "check" };
  db.prepare("DELETE FROM sent_lines WHERE id = ?").run(id);
  return { ok: false, error: "failed" };
}

/** Sends it, and forgets the friend's address. Someone who said no more gets nothing, and the sender isn't told. */
async function deliver(id: string): Promise<boolean> {
  const row = db.prepare("SELECT l.*, p.email FROM sent_lines l JOIN comment_people p ON p.id = l.person_id WHERE l.id = ? AND l.sent_at IS NULL").get(id) as
    | (SentLine & { post_id: string; friend: string | null; email: string })
    | undefined;
  const article = row && getArticle(row.post_id);
  if (!row?.friend || !article || !commentsOpen(article)) return false;
  if (!wantsNoMore(row.friend) && !(await friendMail(row.friend, article, { id, href: lineHref(article, id), from: row.email, name: row.name, words: row.words, quote: row.quote }, fingerprint(row.friend)))) return false;
  db.prepare("UPDATE sent_lines SET friend = NULL, sent_at = ? WHERE id = ?").run(now(), id);
  return true;
}

/** The button behind the link in the sender's own email. */
export async function confirmLine(secret: string): Promise<{ href: string } | "failed" | null> {
  const row = db.prepare("SELECT l.id, l.name, l.person_id, l.sent_at, a.slug FROM sent_lines l JOIN posts a ON a.id = l.post_id WHERE l.token_hash = ?").get(digest(secret)) as
    | { id: string; name: string; person_id: string | null; sent_at: string | null; slug: string | null }
    | undefined;
  if (!row?.person_id) return null;
  if (!row.sent_at) {
    if (!(await deliver(row.id))) return "failed";
    db.prepare("UPDATE comment_people SET confirmed_at = COALESCE(confirmed_at, ?), name = ? WHERE id = ?").run(now(), row.name, row.person_id);
    await remember(row.person_id);
  }
  return { href: row.slug ? `/a/${row.slug}` : "/" };
}

/** What a friend sent, for the page their link opens. */
export function sentLine(article: ArticleRow, id: string | undefined): SentLine | null {
  if (!id) return null;
  const row = db.prepare("SELECT quote, prefix, words, name FROM sent_lines WHERE id = ? AND post_id = ?").get(id, article.id) as SentLine | undefined;
  // a plain object: it goes to the browser
  return row ? { ...row } : null;
}

/** For her: which sentences were passed on. Never by whom, to whom, or with what words. */
export const passedOn = (id: string): { quote: string; times: number }[] =>
  (db.prepare("SELECT quote, COUNT(*) AS times FROM sent_lines WHERE post_id = ? AND (friend IS NULL OR sent_at IS NOT NULL) GROUP BY quote ORDER BY times DESC, MAX(created_at) DESC LIMIT 12").all(id) as { quote: string; times: number }[]).map((r) => ({ ...r }));

/* ---- no more of these ---- */

const wantsNoMore = (email: string): boolean => db.prepare("SELECT 1 FROM no_more_letters WHERE address = ?").get(fingerprint(email)) != null;

/** The link under those emails carries the address's fingerprint, which only this Publik can make. */
export function noMoreLetters(address: string): boolean {
  if (!/^[A-Za-z0-9_-]{43}$/.test(address)) return false;
  db.prepare("INSERT INTO no_more_letters (address) VALUES (?) ON CONFLICT(address) DO NOTHING").run(address);
  return true;
}

/** Called by the clock: what nobody confirmed in a week, and people who then have nothing left here. */
export function dropUnconfirmedComments(): void {
  const old = new Date(Date.now() - UNCONFIRMED_MS).toISOString();
  db.prepare("DELETE FROM essay_comments WHERE state = 'unconfirmed' AND created_at < ?").run(old);
  db.prepare("DELETE FROM sent_lines WHERE friend IS NOT NULL AND sent_at IS NULL AND created_at < ?").run(old);
  db.prepare("DELETE FROM comment_people WHERE confirmed_at IS NULL AND created_at < ? AND id NOT IN (SELECT person_id FROM essay_comments WHERE person_id IS NOT NULL) AND id NOT IN (SELECT person_id FROM sent_lines WHERE person_id IS NOT NULL)").run(old);
}
