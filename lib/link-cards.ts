/**
 * What the links in posts lead to: title, a line and a picture, read from
 * the page itself (the og: tags every site has for this) and kept here.
 *
 * The looking up is done by this server, never by a reader's browser. A link
 * in one of her own posts also gets its picture copied, small, and served
 * from here (/api/card), so her visitors ask no other site for anything.
 */
import sharp from "sharp";
import { db, newId, setUpTables } from "@/db/client";
import { readPreview, readPicture } from "@/lib/blog-feed";
import { siteOrigin } from "@/lib/email/config";
import { eventPicture } from "@/lib/events/cover";
import { coverPath, type EventRow } from "@/lib/events/events";
import { eventAt } from "@/lib/events/invitation";
import { previewLine } from "@/lib/events/view";
import { linkIn, type LinkCard } from "@/lib/link-card";
import type { StreamRow } from "@/lib/social";

setUpTables(() => {
  db.exec(`
CREATE TABLE IF NOT EXISTS link_cards (
  url          TEXT PRIMARY KEY,
  -- names its picture at /api/card
  id           TEXT NOT NULL UNIQUE,
  -- no title: the page had nothing to show, or didn't answer
  title        TEXT,
  text         TEXT,
  image        TEXT,
  -- a small copy (webp), for links in her own posts; copied = it was tried
  picture      BLOB,
  copied       INTEGER NOT NULL DEFAULT 0,
  checked_at   TEXT NOT NULL,
  failures     INTEGER NOT NULL DEFAULT 0
);
`);
});

const DAY = 86_400_000;
const LONGEST_URL = 2000;
/** a page that didn't answer is asked again the next day, this many times in all */
const TRIES = 3;
/** looked up after one page view; the rest come with the next */
const PER_PAGE = 12;
const AT_ONCE = 4;
/** her own posts looked through for links without a card, and how many are fetched per round of the clock */
const OWN_POSTS = 300;
const OWN_PER_ROUND = 5;
/** cards for other people's links are let go after this long */
const KEPT_DAYS = 60;

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

type CardRow = { url: string; id: string; title: string | null; text: string | null; image: string | null; copied: number; has_picture: number; checked_at: string; failures: number };

function rowFor(url: string): CardRow | undefined {
  return db.prepare("SELECT url, id, title, text, image, copied, picture IS NOT NULL AS has_picture, checked_at, failures FROM link_cards WHERE url = ?").get(url) as CardRow | undefined;
}

/** `own`: on her pages, where only a picture this server has itself is shown. */
function asCard(row: CardRow | undefined, own: boolean): LinkCard | null {
  if (!row?.title) return null;
  return { url: row.url, title: row.title, text: row.text, image: row.has_picture ? `/api/card/${row.id}` : own ? null : row.image };
}

function wants(row: CardRow | undefined): boolean {
  if (!row) return true;
  return !row.title && row.failures > 0 && row.failures < TRIES && Date.parse(row.checked_at) < Date.now() - DAY;
}

/** The card for a post of hers. */
export function ownLinkCard(text: string | null): LinkCard | null {
  const url = linkIn(text);
  return url ? asCard(rowFor(url), true) : null;
}

/** The card of an address itself: what stands under a quote that may not be shown. */
export function ownCardOf(url: string): LinkCard | null {
  return asCard(rowFor(url), true);
}

/** The rows of a feed with a card on each post that has a link and nothing else to show; `missing` are still to be looked up. */
export function withLinkCards(rows: StreamRow[]): { rows: StreamRow[]; missing: string[] } {
  const missing = new Set<string>();
  const out = rows.map((row) => {
    const { item } = row;
    if (item.article || item.episode || item.blog || item.quote || (item.media_json && item.media_json !== "[]")) return row;
    const url = linkIn(item.content);
    if (!url || url.length > LONGEST_URL) return row;
    const known = rowFor(url);
    if (wants(known)) missing.add(url);
    const card = asCard(known, false);
    return card ? { ...row, item: { ...item, card } } : row;
  });
  return { rows: out, missing: [...missing] };
}

/** Looks up what a page of the feed was missing, a few at a time. */
export async function fetchLinkCards(urls: string[]): Promise<void> {
  const queue = urls.slice(0, PER_PAGE);
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) await lookUp(url);
    }),
  );
}

/** The same link asked for twice at once (the box and the post itself) is fetched once. */
const asking = new Map<string, Promise<void>>();

function lookUp(url: string): Promise<void> {
  const going = asking.get(url);
  if (going) return going;
  const work = fetchCard(url)
    .catch((error) => console.error("[card] couldn't look up a link:", error))
    .finally(() => asking.delete(url));
  asking.set(url, work);
  return work;
}

async function fetchCard(url: string): Promise<void> {
  if (url.length > LONGEST_URL) return;
  // a post from a blog she follows came with everything already
  const known = fromBlog(url) ?? fromEvent(url);
  const page = known?.image && known.text ? known : await readPreview(url);
  const found = typeof page === "string" ? known : { title: known?.title ?? page.title, text: known?.text ?? page.text, image: known?.image ?? page.image };
  db.prepare(
    `INSERT INTO link_cards (url, id, title, text, image, checked_at, failures) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(url) DO UPDATE SET title = excluded.title, text = excluded.text, image = excluded.image, checked_at = excluded.checked_at,
       failures = CASE WHEN excluded.failures = 0 THEN 0 ELSE failures + 1 END`,
  ).run(url, newId(), found?.title ?? null, found?.text ?? null, found?.image ?? null, iso(Date.now()), found ? 0 : 1);
}

function fromBlog(url: string): Omit<LinkCard, "url"> | null {
  const post = db
    .prepare("SELECT COALESCE(p.title, b.name) AS title, p.text, p.image FROM blog_posts p JOIN blogs b ON b.id = p.blog_id WHERE p.url = ? LIMIT 1")
    .get(url) as Omit<LinkCard, "url"> | undefined;
  return post ? { ...post } : null;
}

/** An event of her own: known without asking this very server for the page. Null for one she no longer has. */
function fromEvent(url: string): Omit<LinkCard, "url"> | null {
  const event = eventAt(url);
  return event && { title: event.title, text: previewLine(event, Date.now()), image: siteOrigin() + coverPath(event) };
}

/** After an event changed: the card in posts about it says what's true now. */
export async function renewEventCard(slug: string): Promise<void> {
  const url = `${siteOrigin()}/events/${slug}`;
  if (Number(db.prepare("DELETE FROM link_cards WHERE url = ?").run(url).changes) > 0) await makeOwnCard(url);
}

/** For something she writes: the card, with its picture copied here. */
export async function makeOwnCard(url: string): Promise<LinkCard | null> {
  if (wants(rowFor(url))) await lookUp(url);
  const row = rowFor(url);
  if (row?.title && row.image && !row.copied) {
    const picture = await smallCopy(eventAt(url) ?? row.image);
    db.prepare("UPDATE link_cards SET picture = ?, copied = 1 WHERE url = ?").run(picture, url);
  }
  return asCard(rowFor(url), true);
}

/** For a page of a group: cards for the links that have none yet, a few at a time. Her own events need none. */
export async function makeOwnCards(texts: (string | null)[]): Promise<void> {
  const urls = [...new Set(texts.flatMap((text) => linkIn(text) ?? []))].filter((url) => {
    const row = rowFor(url);
    return url.length <= LONGEST_URL && !eventAt(url) && (wants(row) || Boolean(row?.title && row.image && !row.copied));
  });
  for (const url of urls.slice(0, OWN_PER_ROUND)) await makeOwnCard(url);
}

/** What the box shows at once when she shares a link; the picture follows. Never null: the address itself is something. */
export function cardToShare(url: string): LinkCard {
  const row = asCard(rowFor(url), false);
  if (row) return row;
  const post = fromBlog(url) ?? fromEvent(url);
  return { url, title: post?.title ?? new URL(url).host.replace(/^www\./, ""), text: post?.text ?? null, image: post?.image ?? null };
}

/** Wide enough for the card on a sharp screen. Only plain picture formats: an SVG is a document of its own. */
async function smallCopy(of: string | EventRow): Promise<Buffer | null> {
  try {
    const file = typeof of === "string" ? await readPicture(of) : (await eventPicture(of)).data;
    if (!file) return null;
    const picture = sharp(file, { limitInputPixels: 50_000_000 });
    const { format } = await picture.metadata();
    if (!["jpeg", "png", "webp", "gif", "heif"].includes(format ?? "")) return null;
    return await picture.autoOrient().resize({ width: 1200, height: 800, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  } catch {
    return null;
  }
}

export function cardPicture(id: string): Uint8Array | null {
  const row = db.prepare("SELECT picture FROM link_cards WHERE id = ?").get(id) as { picture: Uint8Array | null } | undefined;
  return row?.picture ?? null;
}

let tidied = 0;

/**
 * The clock's part (lib/clock): cards for links in her own posts that have
 * none yet, such as posts from the app, from before there were cards, or
 * just edited. Once a day the cards nobody needs any more go.
 */
export async function prepareOwnCards(): Promise<void> {
  const bodies = (limit: number) =>
    (db.prepare("SELECT body FROM posts WHERE kind = 'note' AND body LIKE '%http%' AND published_at IS NOT NULL ORDER BY published_at DESC LIMIT ?").all(limit) as { body: string }[]).flatMap(
      ({ body }) => linkIn(body) ?? [],
    );
  const unready = [...new Set(bodies(OWN_POSTS))].filter((url) => {
    const row = rowFor(url);
    return url.length <= LONGEST_URL && (wants(row) || Boolean(row?.title && row.image && !row.copied));
  });
  for (const url of unready.slice(0, OWN_PER_ROUND)) await makeOwnCard(url);

  if (Date.now() - tidied < DAY) return;
  tidied = Date.now();
  const hers = new Set(bodies(-1));
  const old = db.prepare("SELECT url FROM link_cards WHERE checked_at < ?").all(iso(Date.now() - KEPT_DAYS * DAY)) as { url: string }[];
  const drop = db.prepare("DELETE FROM link_cards WHERE url = ?");
  for (const { url } of old) if (!hers.has(url)) drop.run(url);
}
