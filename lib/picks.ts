/**
 * Picks: things she has chosen to pass on, with her own words on why. Links,
 * and posts: her own, and other people's (lib/pick-posts). They
 * come after an essay, once it's signed off, under a heading of their own.
 * A newsletter is an essay that is mostly picks: a few words if she likes, the
 * picks, and only then the sign-off (isNewsletter in lib/articles). Everything else
 * (drafts, planning, the page, the email) is the essay's.
 *
 * A pick added in the editor waits until the essay is saved, so a published
 * essay only changes when she presses Update. Its picture is kept here, since
 * an email from last year should still show it. When someone deletes their
 * post, or she hers, it goes from here too (forgetPost).
 *
 * What she collects while reading waits under NEXT, until an essay has it.
 */
import sharp from "sharp";
import { db, newId, setUpTables, transaction } from "@/db/client";
import { config } from "@/lib/config";
import type { Size } from "@/lib/pick-size";
import { pickView, type Pick, type PickPost } from "@/lib/pick-view";

setUpTables(() => {
  db.exec(`
-- the heading over an essay's picks; id is the essay's
CREATE TABLE IF NOT EXISTS letters (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL DEFAULT '',
  intro      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS letter_items (
  -- long, because it names the picture at /api/letter
  id            TEXT PRIMARY KEY,
  -- the essay's
  letter_id     TEXT NOT NULL,
  position      INTEGER NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('link', 'heading')),
  url           TEXT,
  title         TEXT NOT NULL,
  -- her words on why
  why           TEXT NOT NULL DEFAULT '',
  -- null: Publik suggests one (lib/pick-size)
  size          TEXT CHECK (size IN ('large', 'small', 'words')),
  -- JPEG, since not every email app shows WebP: as wide as the text, and a square
  picture       BLOB,
  square        BLOB,
  picture_width INTEGER
);
CREATE INDEX IF NOT EXISTS letter_items_by_letter ON letter_items (letter_id, position);
`);
  // added in the editor, not saved with the essay yet
  if (!(db.prepare("PRAGMA table_info(letter_items)").all() as { name: string }[]).some((c) => c.name === "waiting_since")) db.exec("ALTER TABLE letter_items ADD COLUMN waiting_since TEXT");
  // links first: a few words, the picks, and the sign-off last
  if (!(db.prepare("PRAGMA table_info(letters)").all() as { name: string }[]).some((c) => c.name === "newsletter")) db.exec("ALTER TABLE letters ADD COLUMN newsletter INTEGER NOT NULL DEFAULT 0");
  // posts, not only links: as JSON, its address to find it by, and its writer's picture; and a line quoted from a link
  const has = new Set((db.prepare("PRAGMA table_info(letter_items)").all() as { name: string }[]).map((c) => c.name));
  for (const [name, type] of [["post_json", "TEXT"], ["post_uri", "TEXT"], ["face", "BLOB"], ["quote", "TEXT NOT NULL DEFAULT ''"]]) if (!has.has(name)) db.exec(`ALTER TABLE letter_items ADD COLUMN ${name} ${type}`);
  db.exec("CREATE INDEX IF NOT EXISTS letter_items_by_post ON letter_items (post_uri) WHERE post_uri IS NOT NULL");
  lettersToDrafts();
});

/** Collected, and not in anything yet. */
export const NEXT = "next";

/** Letters written before picks were part of an essay: the ones nobody got become drafts. */
function lettersToDrafts(): void {
  const old = db
    .prepare(
      `SELECT id, title, intro FROM letters l WHERE id LIKE 'letter-%' AND EXISTS (SELECT 1 FROM letter_items i WHERE i.letter_id = l.id)
         AND NOT EXISTS (SELECT 1 FROM email_mailings m WHERE m.post_id = l.id AND (m.state = 'sent' OR m.content_json IS NOT NULL OR EXISTS (SELECT 1 FROM email_deliveries d WHERE d.mailing_id = m.id)))`,
    )
    .all() as { id: string; title: string; intro: string }[];
  for (const { id, title, intro } of old) {
    const essay = newId();
    const html = intro.trim() && `<p>${intro.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br />")}</p>`;
    db.prepare("INSERT INTO posts (id, kind, title, body, content_html, visibility) VALUES (?, 'article', ?, ?, ?, 'private')").run(essay, title || "Newsletter", intro.trim(), html);
    db.prepare("DELETE FROM email_mailings WHERE post_id = ?").run(id);
    db.prepare("UPDATE letter_items SET letter_id = ? WHERE letter_id = ?").run(essay, id);
    db.prepare("UPDATE letters SET id = ?, title = '', intro = '', newsletter = 1 WHERE id = ?").run(essay, id);
  }
}

export type { Pick, PickPost } from "@/lib/pick-view";
/** What the editor sends: the picks in their order, and the ones taken away. */
export type PicksDraft = { heading: string; items: { id: string; title: string; why: string; quote: string; size: Size | null }[]; removed: string[] };

const TITLE_MAX = 200;
const WHY_MAX = 2000;
const QUOTE_MAX = 600;
const PICKS_MAX = 100;
/** twice the text's width in the email, and twice the small picture's */
const LARGE = 1064;
const SQUARE = 272;

export function listPicks(essayId: string): Pick[] {
  return (db.prepare(`SELECT ${COLUMNS} FROM letter_items WHERE letter_id = ? AND waiting_since IS NULL ORDER BY position, rowid`).all(essayId) as Row[]).map(toPick);
}

const COLUMNS = "id, kind, url, title, why, quote, size, picture_width, post_json";
type Row = Omit<Pick, "post"> & { post_json: string | null };
const toPick = ({ post_json, ...row }: Row): Pick => ({ ...row, post: post_json ? (JSON.parse(post_json) as PickPost) : null });

export const hasPicks = (essayId: string): boolean => db.prepare("SELECT 1 FROM letter_items WHERE letter_id = ? AND kind = 'link' AND waiting_since IS NULL LIMIT 1").get(essayId) != null;

/** What readers get: a heading nobody wrote anything in stays out. */
export function shownPicks(essayId: string): { heading: string; items: Pick[] } {
  const items = listPicks(essayId).filter((i) => i.kind === "link" || i.title);
  return { heading: picksHeading(essayId), items: items.some((i) => i.kind === "link") ? items : [] };
}

export const picksHeading = (essayId: string): string => (db.prepare("SELECT title FROM letters WHERE id = ?").get(essayId) as { title: string } | undefined)?.title ?? "";

export function startNewsletter(essayId: string): void {
  db.prepare("INSERT INTO letters (id, newsletter) VALUES (?, 1) ON CONFLICT(id) DO UPDATE SET newsletter = 1").run(essayId);
}

export const startedAsNewsletter = (essayId: string): boolean => db.prepare("SELECT 1 FROM letters WHERE id = ? AND newsletter = 1").get(essayId) != null;

export type NewPick = { kind: "link" | "heading"; url?: string; title: string; picture?: Uint8Array | null; post?: PickPost; face?: Uint8Array | null };

/** Kept until the essay is saved with it (savePicks); under NEXT, until something has it. Null when there are too many. */
export async function addPick(essayId: string, { kind, url, title, picture, post, face }: NewPick): Promise<Pick | null> {
  const copies = picture ? await forEmail(picture) : null;
  const portrait = face ? await forFace(face) : null;
  const id = newId() + newId();
  // added once and never saved
  db.prepare("DELETE FROM letter_items WHERE waiting_since < ?").run(new Date(Date.now() - 86_400_000).toISOString());
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM letter_items WHERE letter_id = ?").get(essayId) as { n: number };
  if (n >= PICKS_MAX) return null;
  const pick: Pick = { id, kind, url: url ?? null, title: title.slice(0, TITLE_MAX), why: "", quote: "", size: null, picture_width: copies?.width ?? null, post: post ? { ...post, face: portrait != null } : null };
  db.prepare("INSERT INTO letter_items (id, letter_id, position, kind, url, title, picture, square, picture_width, waiting_since, post_json, post_uri, face) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    id,
    essayId,
    n + 1,
    kind,
    pick.url,
    pick.title,
    copies?.large ?? null,
    copies?.square ?? null,
    pick.picture_width,
    essayId === NEXT ? null : new Date().toISOString(),
    pick.post && JSON.stringify(pick.post),
    pick.post?.uri ?? null,
    portrait,
  );
  return pick;
}

/** Whether it's collected already: a post by its address, a link by where it goes. */
export const isCollected = ({ uri, url }: { uri?: string; url?: string }): boolean =>
  db.prepare("SELECT 1 FROM letter_items WHERE letter_id = ? AND (post_uri = ? OR (post_uri IS NULL AND url = ?)) LIMIT 1").get(NEXT, uri ?? "", url ?? "") != null;

/** Something collected, put in an essay. It stays collected until the essay is saved with it. */
export function takeCollected(id: string, essayId: string): Pick | null {
  const next = newId() + newId();
  const done = db
    .prepare(
      `INSERT INTO letter_items (id, letter_id, position, kind, url, title, why, quote, size, picture, square, picture_width, post_json, post_uri, face, waiting_since)
         SELECT ?, ?, 1 + (SELECT COUNT(*) FROM letter_items WHERE letter_id = ?), kind, url, title, why, quote, size, picture, square, picture_width, post_json, post_uri, face, ? FROM letter_items
           WHERE id = ? AND letter_id = ? AND (SELECT COUNT(*) FROM letter_items WHERE letter_id = ?) < ?`,
    )
    .run(next, essayId, essayId, new Date().toISOString(), id, NEXT, essayId, PICKS_MAX);
  return Number(done.changes) === 1 ? toPick(db.prepare(`SELECT ${COLUMNS} FROM letter_items WHERE id = ?`).get(next) as Row) : null;
}

export function throwAway(id: string): void {
  db.prepare("DELETE FROM letter_items WHERE id = ? AND letter_id = ?").run(id, NEXT);
}

/** A post is gone, or no longer for everyone: it leaves every newsletter. With `by`, only if they wrote it. */
export function forgetPost(uri: string, by?: string): void {
  db.prepare("DELETE FROM letter_items WHERE post_uri = ? AND (? IS NULL OR json_extract(post_json, '$.author') = ?)").run(uri, by ?? null, by ?? null);
}
const forgetOwn = (postId: string) => forgetPost(`${config.origin.replace(/\/$/, "")}/posts/${postId}`);

/** Saves them with the essay. Picks added from another window stay, after the ones this window knows. */
export function savePicks(essayId: string, { heading, items, removed }: PicksDraft): void {
  transaction(() => {
    db.prepare("INSERT INTO letters (id, title) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET title = excluded.title").run(essayId, heading.trim().slice(0, TITLE_MAX));
    const drop = db.prepare("DELETE FROM letter_items WHERE id = ? AND letter_id = ?");
    for (const id of removed) drop.run(id, essayId);
    const known = new Set(items.map((i) => i.id));
    const others = listPicks(essayId).filter((i) => !known.has(i.id));
    const write = db.prepare("UPDATE letter_items SET position = ?, title = ?, why = ?, quote = ?, size = ?, waiting_since = NULL WHERE id = ? AND letter_id = ?");
    [...items, ...others].forEach((i, n) => write.run(n + 1, i.title.trim().slice(0, TITLE_MAX), i.why.trim().slice(0, WHY_MAX), i.quote.trim().slice(0, QUOTE_MAX), i.size, i.id, essayId));
    db.prepare(
      `DELETE FROM letter_items WHERE letter_id = ?1 AND kind = 'link' AND EXISTS (SELECT 1 FROM letter_items i WHERE i.letter_id = ?2 AND i.waiting_since IS NULL
         AND CASE WHEN letter_items.post_uri IS NULL THEN i.post_uri IS NULL AND i.url = letter_items.url ELSE i.post_uri = letter_items.post_uri END)`,
    ).run(NEXT, essayId);
  });
}

/** The essay got a new id (lib/renew). */
export function movePicks(from: string, to: string): void {
  forgetOwn(from);
  db.prepare("UPDATE letter_items SET letter_id = ? WHERE letter_id = ?").run(to, from);
  db.prepare("UPDATE letters SET id = ? WHERE id = ?").run(to, from);
}

/** The essay is deleted (lib/posts). */
export function deletePicks(essayId: string): void {
  forgetOwn(essayId);
  db.prepare("DELETE FROM letter_items WHERE letter_id = ?").run(essayId);
  db.prepare("DELETE FROM letters WHERE id = ?").run(essayId);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Bare HTML for where Publik's own look doesn't reach: other servers, RSS, the app, the download. */
export function picksHtml(essayId: string): string {
  const { heading, items } = shownPicks(essayId);
  if (!items.length) return "";
  const line = (i: Pick) => {
    if (i.kind === "heading") return `<h3>${esc(i.title)}</h3>`;
    const { lead, by, credit } = pickView(i);
    const why = i.why ? esc(i.why).replace(/\n/g, "<br>") : "";
    const link = (text: string) => `<a href="${esc(i.url!)}">${esc(text)}</a>`;
    if (!i.post) return `<p>${link(i.quote ? lead!.text : i.title || i.url!)}${why && `<br>${why}`}</p>`;
    const words = i.title || !i.post.text ? "" : `<blockquote><p>${esc(i.post.text).replace(/\n/g, "<br>")}</p></blockquote>`;
    return `${why && `<p>${why}</p>`}${words}<p>${link(i.title || (by ? `${by.name}${by.from && `, ${by.from}`}` : credit))}</p>`;
  };
  return (heading ? `<h2>${esc(heading)}</h2>` : "") + items.map(line).join("");
}

export function pickPicture(id: string, which: "picture" | "square" | "face"): Uint8Array | null {
  const row = db.prepare(`SELECT ${which} AS data FROM letter_items WHERE id = ?`).get(id) as { data: Uint8Array | null } | undefined;
  return row?.data ?? null;
}

/** An arch is taller than it's wide, and faces sit high in a picture. */
const forFace = (data: Uint8Array): Promise<Buffer | null> =>
  sharp(data, { limitInputPixels: 50_000_000 }).autoOrient().flatten({ background: "#fff" }).resize({ width: 300, height: 348, fit: "cover", position: "top" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer().catch(() => null);

/** Cut here, not in the email: many email apps can't. A tall picture is cut to 3:2, so it doesn't fill a whole phone. */
async function forEmail(data: Uint8Array): Promise<{ large: Buffer; square: Buffer; width: number } | null> {
  try {
    const picture = sharp(data, { limitInputPixels: 50_000_000 }).autoOrient().flatten({ background: "#fff" });
    const { autoOrient: about } = await sharp(data).metadata();
    const width = Math.min(LARGE, about.width);
    const height = Math.min(Math.round((about.height * width) / about.width), Math.round((width * 2) / 3));
    const jpeg = { quality: 80, mozjpeg: true };
    const large = await picture.clone().resize({ width, height, fit: "cover" }).jpeg(jpeg).toBuffer();
    const square = await picture.clone().resize({ width: SQUARE, height: SQUARE, fit: "cover" }).jpeg(jpeg).toBuffer();
    return { large, square, width };
  } catch (error) {
    console.error("[picks] a picture couldn't be used:", error);
    return null;
  }
}
