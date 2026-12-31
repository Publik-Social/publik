/**
 * Bringing in work from other services (Settings > Import). Three steps:
 *
 *   checked   the file is here and read, and she sees what's in it
 *   running   posts are being added, oldest first
 *   done      she can see what arrived, and undo all of it
 *
 * Quiet on purpose: posts are written straight to the database with their
 * old dates, and nothing here ever calls lib/deliver or lib/email. Nothing
 * becomes more public than it was.
 *
 * The work goes on after her request is answered. If the server restarts
 * halfway, the minute clock picks it up; what already arrived is skipped.
 */
import { randomBytes } from "node:crypto";
import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { db, UPLOAD_DIR } from "@/db/client";
import { importArticle, slugify, uniqueSlug } from "@/lib/articles";
import type { Kind } from "@/lib/formats";
import { normalizeLanguage } from "@/lib/language-list";
import { uploadMedia } from "@/lib/media";
import { deletePostRows, importPost } from "@/lib/posts";
import { visibilityForNewPost, type Visibility } from "@/lib/privacy";
import { largestImport, roomLeft } from "@/lib/storage";
import { gunzipTo, isGzip, type Archive } from "@/lib/importing/archive";
import { cleanSite, ghostLink, NotGhost, readGhost, SOMEWHERE, wholePicture, type GhostEssay, type GhostFile } from "@/lib/importing/ghost";
import { convertEssay, esc } from "@/lib/importing/essay-html";
import { GHOST } from "@/lib/importing/ghost-html";
import { FacebookPages, NotFacebook, readFacebook } from "@/lib/importing/facebook";
import { InstagramPages, NotInstagram, readInstagram, thatFit, type InstagramFile } from "@/lib/importing/instagram";
import { NotMastodon, readMastodon, type MastodonFile } from "@/lib/importing/mastodon";
import { fetchPicture, imageType, keepPicture, type PictureResult } from "@/lib/importing/pictures";
import { NotSubstack, readSubstack, substackLink, type SubstackEssay } from "@/lib/importing/substack";
import { convertSubstackHtml } from "@/lib/importing/substack-html";
import { NotWordPress, readWordPress, WORDPRESS, type WordPressEssay } from "@/lib/importing/wordpress";
import { NotX, readX } from "@/lib/importing/x";

const SOURCES = ["substack", "ghost", "wordpress", "mastodon", "instagram", "x", "facebook"] as const;
export type Source = (typeof SOURCES)[number];
type EssayService = "substack" | "ghost" | "wordpress";
type Essay = SubstackEssay | GhostEssay | WordPressEssay;
/** the services that can hand out several files at once */
export const inParts = (source: Source) => source === "instagram" || source === "facebook";
export const isSource = (value: unknown): value is Source => SOURCES.includes(value as Source);
export type ImportState = "checked" | "running" | "done" | "failed" | "undone";

type Found = {
  /** already here from an earlier import */
  here: number;
  pictures: number;
  first: string | null;
  last: string | null;
};

export type EssaySummary = Found & {
  published: number;
  subscribers: number;
  paying: number;
  drafts: number;
  /** only Substack has these */
  podcasts?: number;
  threads?: number;
  pages: number;
  empty: number;
  host: string | null;
  /** Ghost: pictures from her site that aren't in the file, and those that are */
  apart?: number;
  packed?: number;
};

export type MastodonSummary = Found & {
  posts: number;
  followers: number;
  /** pictures behind a warning: left out unless she asks for them */
  hidden: number;
  boosts: number;
  replies: number;
  polls: number;
  messages: number;
  /** what the pictures and clips take up */
  bytes: number;
};

export type XSummary = Found & {
  posts: number;
  /** pictures marked as sensitive: left out unless she asks for them */
  hidden: number;
  reposts: number;
  replies: number;
  /** in communities and circles */
  closed: number;
  bytes: number;
};

/** All of it goes to her archive. */
export type FacebookSummary = Found & {
  bytes: number;
  sizes: { date: string; bytes: number; archived?: boolean }[];
  shares: number;
  elsewhere: number;
  missing: number;
};

export type InstagramSummary = Found & {
  bytes: number;
  /** date and size of each post, to tell how many fit */
  sizes: { date: string; bytes: number; archived?: boolean }[];
  /** she asked for her archived posts too */
  withArchived?: boolean;
  stories: number;
  archived: number;
  missing: number;
  closed: boolean | null;
};

export type Options = { visibility: Visibility; language: string | null; host: string | null; hidden: boolean };

export type ImportRow = {
  id: string;
  state: ImportState;
  /** where it waits; several files have a "/" between them */
  file: string | null;
  options: Options | null;
  total: number;
  done: number;
  created_at: string;
  finished_at: string | null;
  /** titles of what was too long to save */
  skipped: string[];
} & ({ source: EssayService; summary: EssaySummary } | { source: "mastodon"; summary: MastodonSummary } | { source: "instagram"; summary: InstagramSummary } | { source: "x"; summary: XSummary } | { source: "facebook"; summary: FacebookSummary });

/** where files wait: beside the database, like the other temporary files there */
export const DATA_DIR = path.dirname(UPLOAD_DIR);
const WAITING = /^\.bring-[0-9a-f]{16}\.(zip|tar)$/;
export const waitingFile = (kind: "zip" | "tar" = "zip") => path.join(DATA_DIR, `.bring-${randomBytes(8).toString("hex")}.${kind}`);
/** a file that waits for the others it came with */
export const isWaitingFile = (name: string) => WAITING.test(name);
const paths = (file: string) => file.split("/").map((name) => path.join(DATA_DIR, path.basename(name)));
const removeAll = (files: string[]) => Promise.all(files.map((f) => rm(f, { force: true })));
const FORGET_MS = 24 * 60 * 60 * 1000;
const MAX_TRIES = 3;
const MEDIA_MAX = 50 * 1024 * 1024; // as large as an upload may be (lib/media)

function toRow(row: Record<string, unknown> | undefined): ImportRow | null {
  if (!row) return null;
  return {
    id: String(row.id),
    source: row.source as Source,
    state: row.state as ImportState,
    file: (row.file as string | null) ?? null,
    summary: JSON.parse(String(row.summary_json)),
    options: row.options_json ? (JSON.parse(String(row.options_json)) as Options) : null,
    total: Number(row.total),
    done: Number(row.done),
    created_at: String(row.created_at),
    finished_at: (row.finished_at as string | null) ?? null,
    skipped: JSON.parse(String(row.skipped_json)) as string[],
  } as ImportRow;
}

export const getImport = (id: string): ImportRow | null => toRow(db.prepare("SELECT * FROM imports WHERE id = ?").get(id) as Record<string, unknown> | undefined);

/** Finished imports, newest first. */
export const pastImports = (): ImportRow[] =>
  (db.prepare("SELECT * FROM imports WHERE state = 'done' ORDER BY finished_at DESC").all() as Record<string, unknown>[]).map((r) => toRow(r)!);

export const runningImport = (): ImportRow | null => toRow(db.prepare("SELECT * FROM imports WHERE state = 'running' LIMIT 1").get() as Record<string, unknown> | undefined);

const HERE = db.prepare("SELECT i.post_id FROM import_items i JOIN posts p ON p.id = i.post_id WHERE i.source = ? AND i.key = ?");
const isHere = (source: Source, key: string) => HERE.get(source, key) != null;

async function forget(row: ImportRow): Promise<void> {
  if (row.file) await removeAll(paths(row.file));
  db.prepare("DELETE FROM imports WHERE id = ? AND state = 'checked'").run(row.id);
}

type Checked = { summary: ImportRow["summary"]; total: number };

function span(dates: (string | null)[]): Pick<Found, "first" | "last"> {
  const known = dates.filter((d): d is string => d != null).sort();
  return { first: known[0] ?? null, last: known.at(-1) ?? null };
}

/** A Ghost or WordPress essay's cover is apart from its text; a Substack essay's is its first picture. */
const picturesOf = (e: Essay): string[] => [...new Set("cover" in e && e.cover ? [e.cover, ...e.pictures] : e.pictures)];

function whereabouts(ghost: GhostFile, pictures: string[]): { packed: number; apart: number } {
  const packed = pictures.filter((src) => ghost.picture(src)).length;
  return { packed, apart: pictures.filter((src) => src.startsWith(`https://${SOMEWHERE}/`) && !ghost.picture(src)).length };
}

/** Whether the old site has to be up: a few pictures missing from a full export are gone there too. */
export const needsSite = ({ apart = 0, packed = 0 }: EssaySummary) => apart > packed;

async function checkEssays(source: EssayService, file: string): Promise<Checked | null> {
  const ghost = source === "ghost" ? await readGhost(file) : null;
  const { essays, left, host } = ghost ? { ...ghost, host: ghost.site } : source === "wordpress" ? await readWordPress(file) : await readSubstack(file);
  if (essays.length === 0) return null;
  const fresh = essays.filter((e) => !isHere(source, e.key));
  const count = (who: SubstackEssay["who"]) => fresh.filter((e) => e.who === who).length;
  return {
    total: fresh.length,
    summary: {
      published: count("public"),
      subscribers: count("subscribers"),
      paying: count("paying"),
      drafts: count("draft"),
      here: essays.length - fresh.length,
      pictures: fresh.reduce((n, e) => n + picturesOf(e).length, 0),
      ...left,
      ...span(fresh.map((e) => e.date)),
      host,
      ...(ghost && whereabouts(ghost, fresh.flatMap(picturesOf))),
    },
  };
}

async function checkMastodon(file: string): Promise<Checked | null> {
  const { archive, posts, left } = await readMastodon(file);
  if (posts.length === 0) return null;
  const fresh = posts.filter((p) => !isHere("mastodon", p.key));
  const shown = fresh.filter((p) => !p.hidden);
  const sizes = new Map(archive.files.map((f) => [f.name, f.size]));
  const media = shown.flatMap((p) => p.media);
  return {
    total: fresh.length,
    summary: {
      posts: shown.filter((p) => p.open).length,
      followers: shown.filter((p) => !p.open).length,
      hidden: fresh.length - shown.length,
      here: posts.length - fresh.length,
      pictures: media.length,
      bytes: media.reduce((n, m) => n + ((m.name && sizes.get(m.name)) || 0), 0),
      ...left,
      ...span(fresh.map((p) => p.date)),
    },
  };
}

async function checkX(file: string): Promise<Checked | null> {
  const { archive, posts, left } = await readX(file);
  if (posts.length === 0) return null;
  const fresh = posts.filter((p) => !isHere("x", p.key));
  const shown = fresh.filter((p) => !p.hidden);
  const sizes = new Map(archive.files.map((f) => [f.name, f.size]));
  const media = shown.flatMap((p) => p.media);
  return {
    total: fresh.length,
    summary: {
      posts: shown.length,
      hidden: fresh.length - shown.length,
      here: posts.length - fresh.length,
      pictures: media.length,
      bytes: media.reduce((n, m) => n + ((m.name && sizes.get(m.name)) || 0), 0),
      ...left,
      ...span(fresh.map((p) => p.date)),
    },
  };
}

async function checkFacebook(files: string[]): Promise<Checked | null> {
  const { posts, left } = await readFacebook(files);
  if (posts.length === 0 && !left.missing) return null;
  const fresh = posts.filter((p) => !isHere("facebook", p.key));
  return {
    total: fresh.length,
    summary: {
      here: posts.length - fresh.length,
      pictures: fresh.reduce((n, p) => n + p.media.filter(Boolean).length, 0),
      bytes: fresh.reduce((n, p) => n + p.bytes, 0),
      sizes: fresh.map(({ date, bytes, archived }) => ({ date, bytes, archived })),
      ...left,
      ...span(fresh.map((p) => p.date)),
    },
  };
}

async function checkInstagram(files: string[], withArchived: boolean): Promise<Checked | null> {
  const { posts, left, closed } = await readInstagram(files, withArchived);
  if (posts.length === 0 && !left.missing) return null;
  const fresh = posts.filter((p) => !isHere("instagram", p.key));
  return {
    total: fresh.length,
    summary: {
      here: posts.length - fresh.length,
      pictures: fresh.reduce((n, p) => n + p.media.filter(Boolean).length, 0),
      bytes: fresh.reduce((n, p) => n + p.bytes, 0),
      sizes: fresh.map(({ date, bytes, archived }) => ({ date, bytes, ...(archived && { archived }) })),
      withArchived,
      closed,
      ...left,
      ...span(fresh.map((p) => p.date)),
    },
  };
}

export type CheckError = "instagram-pages" | "facebook-pages" | `not-${Source}` | "nothing";

/** Read what just arrived and remember what's in it. Only Instagram and Facebook send more than one file. They are deleted when they aren't usable. */
export async function checkImport(source: Source, files: string[], withArchived = false): Promise<{ ok: true; id: string } | { ok: false; error: CheckError }> {
  let found: Checked | null;
  let [file] = files;
  try {
    // older Mastodon servers pack everything as one stream: unpacked once, it can be read a file at a time
    if (source === "mastodon" && (await isGzip(file))) {
      const packed = file;
      file = waitingFile("tar");
      await gunzipTo(packed, file, largestImport());
      await rm(packed, { force: true });
      files = [file];
    }
    if (source === "instagram") found = await checkInstagram(files, withArchived);
    else if (source === "facebook") found = await checkFacebook(files);
    else if (source === "mastodon") found = await checkMastodon(file);
    else if (source === "x") found = await checkX(file);
    else found = await checkEssays(source, file);
  } catch (error) {
    await removeAll(files);
    if (error instanceof InstagramPages) return { ok: false, error: "instagram-pages" };
    if (error instanceof FacebookPages) return { ok: false, error: "facebook-pages" };
    if (![NotSubstack, NotInstagram, NotGhost, NotWordPress, NotMastodon, NotX, NotFacebook].some((known) => error instanceof known)) console.error("[import] couldn't read the file:", error);
    return { ok: false, error: `not-${source}` };
  }
  if (!found) {
    await removeAll(files);
    return { ok: false, error: "nothing" };
  }
  // one waiting file at a time: a new one takes its place
  for (const old of db.prepare("SELECT * FROM imports WHERE state = 'checked'").all() as Record<string, unknown>[]) await forget(toRow(old)!);
  const id = randomBytes(8).toString("hex");
  db.prepare("INSERT INTO imports (id, source, state, file, summary_json, total) VALUES (?, ?, 'checked', ?, ?, ?)").run(id, source, files.map((f) => path.basename(f)).join("/"), JSON.stringify(found.summary), found.total);
  return { ok: true, id };
}

export async function cancelImport(id: string): Promise<void> {
  const row = getImport(id);
  if (row?.state === "checked") await forget(row);
}

/** "https://Lea.substack.com/" -> lea.substack.com */
export function cleanHost(value: string): string | null {
  const host = value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/^www\./, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

/** Start adding. Returns at once; false when it isn't waiting any more or another one is under way. */
export function startImport(id: string, options: Options): boolean {
  const started = db
    .prepare("UPDATE imports SET state = 'running', options_json = ? WHERE id = ? AND state = 'checked' AND NOT EXISTS (SELECT 1 FROM imports WHERE state = 'running')")
    .run(JSON.stringify({ ...options, language: normalizeLanguage(options.language) }), id);
  if (Number(started.changes) !== 1) return false;
  void run(id);
  return true;
}

const work = ((globalThis as { __publikImport?: { id: string | null } }).__publikImport ??= { id: null });

async function run(id: string): Promise<void> {
  if (work.id) return;
  work.id = id;
  try {
    const row = getImport(id);
    if (row?.state !== "running" || !row.file || !row.options) return;
    const tries = db.prepare("UPDATE imports SET tries = tries + 1 WHERE id = ? RETURNING tries").get(id) as { tries: number };
    const files = paths(row.file);
    const [file] = files;
    try {
      if (row.source === "instagram") await addWithPictures(row, row.options, await readInstagram(files, row.summary.withArchived));
      else if (row.source === "facebook") await addWithPictures(row, row.options, await readFacebook(files));
      else if (row.source === "mastodon") await addPosts(row, row.options, await readMastodon(file));
      else if (row.source === "x") {
        const { archive, posts } = await readX(file);
        await addPosts(row, row.options, { archive, posts: posts.map((p) => ({ ...p, open: true, media: p.media.map((m) => ({ ...m, type: "", width: null, height: null })) })) });
      }
      else await addEssays(row.source, row, row.options, file);
      db.prepare("UPDATE imports SET state = 'done', file = NULL, finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(id);
      await removeAll(files);
    } catch (error) {
      console.error("[import] stopped:", error);
      // the clock tries again; after that, what arrived can be kept or undone
      if (tries.tries >= MAX_TRIES) {
        db.prepare("UPDATE imports SET state = 'failed', file = NULL, finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(id);
        await removeAll(files);
      }
    }
  } finally {
    work.id = null;
  }
}

/** Once a minute: go on with an import a restart cut short, and forget files she never came back for. */
export async function resumeImports(now = Date.now()): Promise<void> {
  const running = runningImport();
  if (running && !work.id) void run(running.id);
  for (const r of db.prepare("SELECT * FROM imports WHERE state = 'checked'").all() as Record<string, unknown>[]) {
    const row = toRow(r)!;
    if (now - Date.parse(row.created_at) > FORGET_MS) await forget(row);
  }
  // a file whose upload stopped halfway belongs to no import
  const known = new Set((db.prepare("SELECT file FROM imports WHERE file IS NOT NULL").all() as { file: string }[]).flatMap((r) => r.file.split("/")));
  for (const name of await readdir(DATA_DIR)) {
    if (!WAITING.test(name) || known.has(name)) continue;
    const file = path.join(DATA_DIR, name);
    const info = await stat(file).catch(() => null);
    if (info && now - info.mtimeMs > FORGET_MS) await rm(file, { force: true });
  }
}

/** Runs `fn` over the list, a few at a time. */
async function some<T>(list: T[], atOnce: number, fn: (item: T) => Promise<void>): Promise<void> {
  const queue = [...list];
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await fn(item);
  }));
}

/** How each service's essays are read, their pictures fetched and their words made. */
type EssaySource = {
  essays: Essay[];
  picture: (src: string) => Promise<PictureResult>;
  /** the essay on her old site that a link goes to */
  linked: (href: string) => string | null;
  make: (e: Essay, hooks: { picture: (src: string) => string | null; link: (href: string) => string | null }) => { html: string; cover: string | null; lost: number };
};

const mediaId = (address: string) => address.replace("/api/media/", "");

async function openSubstack(file: string, options: Options): Promise<EssaySource> {
  return {
    essays: (await readSubstack(file)).essays,
    picture: (src) => fetchPicture(src),
    linked: (href) => {
      const to = substackLink(href);
      return to && options.host && to.host === options.host ? to.name : null;
    },
    make: (e, hooks) => {
      const made = convertSubstackHtml(e.html, hooks);
      if (!made.cover) return { ...made, cover: null };
      // an essay that is only a picture keeps it as its text, not as its cover
      return made.html.trim() ? { ...made, cover: mediaId(made.cover.address) } : { ...made, html: made.cover.figure, cover: null };
    },
  };
}

async function openGhost(file: string, options: Options): Promise<EssaySource> {
  const site = cleanSite(options.host ?? "");
  const ghost = await readGhost(file, site ?? undefined);
  return {
    essays: ghost.essays,
    picture: async (src) => {
      const packed = ghost.picture(src);
      return packed ? packed().then(keepPicture).catch(() => ({ problem: "gone" as const })) : fetchPicture(src, "anywhere");
    },
    linked: (href) => (site && ghostLink(href, site)) || (ghost.first && ghostLink(href, ghost.first)) || null,
    make: (e, hooks) => {
      // sign-up and account links only worked on the old site
      const link = (href: string) => (/#\/(portal|share|search)\b/.test(href) ? "" : hooks.link(href));
      const picture = (src: string) => hooks.picture(wholePicture(src));
      const made = convertEssay(e.html, { picture, link }, GHOST);
      const { cover, coverCaption, hidden } = e as GhostEssay;
      const own = cover ? hooks.picture(cover) : null;
      const lost = made.lost + hidden;
      if (own && !made.html.trim()) return { html: `<figure><img src="${own}" alt="">${coverCaption ? `<figcaption>${esc(coverCaption)}</figcaption>` : ""}</figure>`, cover: null, lost };
      // covers have no words under them here, and those often name the photographer
      return { html: made.html + (own && coverCaption ? `<p><em>${esc(coverCaption)}</em></p>` : ""), cover: own ? mediaId(own) : null, lost };
    },
  };
}

async function openWordPress(file: string): Promise<EssaySource> {
  const { essays, linked } = await readWordPress(file);
  return {
    essays,
    picture: (src) => fetchPicture(src, "anywhere"),
    linked,
    make: (e, hooks) => {
      const { html, cover, hidden } = e as WordPressEssay;
      const made = convertEssay(html, hooks, WORDPRESS);
      const own = cover ? hooks.picture(cover) : null;
      const lost = made.lost + hidden;
      if (own && !made.html.trim()) return { html: `<figure><img src="${own}" alt=""></figure>`, cover: null, lost };
      return { html: made.html, cover: own ? mediaId(own) : null, lost };
    },
  };
}

async function addEssays(source: EssayService, row: ImportRow, options: Options, file: string): Promise<void> {
  const from = await { substack: openSubstack, ghost: openGhost, wordpress: openWordPress }[source](file, options);
  const todo = from.essays.filter((e) => !isHere(source, e.key)).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

  // after a restart: count from what's already here
  db.prepare("UPDATE imports SET done = MAX(0, total - ?), skipped_json = '[]' WHERE id = ?").run(todo.length, row.id);

  // every essay's address first, so an essay can link to a later one
  const addresses = new Map<string, string>();
  const taken = new Set<string>();
  for (const r of db.prepare("SELECT i.old_name, p.slug FROM import_items i JOIN posts p ON p.id = i.post_id WHERE i.source = ? AND i.old_name IS NOT NULL AND p.slug IS NOT NULL").all(source) as { old_name: string; slug: string }[]) {
    addresses.set(r.old_name, r.slug);
  }
  for (const e of todo) {
    if (e.who !== "public" && e.who !== "subscribers") continue;
    let slug = uniqueSlug(e.name);
    for (let n = 2; taken.has(slug); n++) slug = uniqueSlug(`${slugify(e.name).slice(0, 70)}-${n}`);
    taken.add(slug);
    addresses.set(e.name, slug);
  }
  const link = (href: string): string | null => {
    const slug = addresses.get(from.linked(href) ?? "");
    return slug ? `/a/${slug}` : null;
  };

  for (const e of todo) {
    // undone or gone meanwhile
    if (getImport(row.id)?.state !== "running") return;
    const own = new Map<string, string>();
    let missed = 0;
    await some(picturesOf(e), 4, async (src) => {
      const result = await from.picture(src);
      if ("id" in result) own.set(src, result.id);
      else missed++;
    });
    const made = from.make(e, { picture: (src) => (own.has(src) ? `/api/media/${own.get(src)}` : null), link });
    const save = (open: boolean) =>
      importArticle(
        {
          title: e.title,
          subtitle: e.subtitle,
          html: made.html,
          coverId: made.cover,
          slug: open ? (addresses.get(e.name) ?? null) : null,
          publishedAt: open ? e.date : null,
          writtenAt: e.date,
          visibility: e.who === "public" ? options.visibility : e.who === "draft" && e.forEveryone ? visibilityForNewPost() : "private",
          language: options.language,
        },
        (id) => {
          db.prepare("INSERT OR REPLACE INTO import_items (source, key, import_id, post_id, old_name, draft, missed, lost) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
            source, e.key, row.id, id, e.name, open ? 0 : 1, missed, made.lost,
          );
        },
      );
    let saved = save(e.who === "public" || e.who === "subscribers");
    // nothing left to show, such as when its only picture is gone: a draft, so she can see to it
    if (!saved.ok && saved.error === "no-body") saved = save(false);
    if (saved.ok) db.prepare("UPDATE imports SET done = done + 1 WHERE id = ?").run(row.id);
    else db.prepare("UPDATE imports SET done = done + 1, skipped_json = json_insert(skipped_json, '$[#]', ?) WHERE id = ?").run(e.title, row.id);
  }
}

/** Keeps a picture or clip that came along in the file. Null when it can't be used, or there's no room. */
async function keepFile(archive: Archive, name: string): Promise<{ id: string; clip: boolean } | null> {
  try {
    const data = await archive.read(name, MEDIA_MAX);
    // Instagram leaves out some endings, so a file without one is looked into
    const ending = /\.(mp4|m4v|webm|mov)$/i.exec(name)?.[1].toLowerCase() ?? (/\.\w{3,4}$/.test(name) || imageType(data) ? null : "mp4");
    if (!ending) {
      const kept = await keepPicture(data);
      return "id" in kept ? { id: kept.id, clip: false } : null;
    }
    const type = ending === "webm" ? "video/webm" : ending === "mov" ? "video/quicktime" : "video/mp4";
    const saved = await uploadMedia(new File([new Uint8Array(data)], "clip", { type }));
    return "id" in saved ? { id: saved.id, clip: true } : null;
  } catch {
    return null;
  }
}

/** Posts from Mastodon and X. They come without their pictures when there is no room for those. */
async function addPosts(row: ImportRow, options: Options, { archive, posts }: Pick<MastodonFile, "archive" | "posts">): Promise<void> {
  const todo = posts.filter((p) => !isHere(row.source, p.key) && (options.hidden || !p.hidden));
  db.prepare("UPDATE imports SET done = MAX(0, total - ?) WHERE id = ?").run(todo.length, row.id);

  for (const p of todo) {
    if (getImport(row.id)?.state !== "running") return;
    const media = [];
    let missed = 0;
    let lost = 0;
    let clips = 0;
    for (const m of p.media) {
      if (m.type.startsWith("audio/")) {
        lost++; // no sound in posts here
        continue;
      }
      const id = m.name ? (await keepFile(archive, m.name))?.id : null;
      if (!id) missed++;
      else {
        media.push({ id, alt_text: m.alt, width: m.width, height: m.height });
        if (/\.(mp4|m4v|webm|mov)$/i.test(m.name ?? "")) clips++;
      }
    }
    const before = p.follows ? (HERE.get(row.source, p.follows) as { post_id: string } | undefined) : undefined;
    // with neither words nor pictures left there is nothing to show
    if (p.body || media.length) {
      const kind: Kind = media.length === 0 ? "note" : clips ? "video" : "photo";
      importPost(
        { kind, body: p.body, publishedAt: p.date, visibility: p.open ? options.visibility : "private", language: normalizeLanguage(p.language) ?? options.language, follows: before?.post_id ?? null, media },
        (id) => {
          db.prepare("INSERT OR REPLACE INTO import_items (source, key, import_id, post_id, missed, lost) VALUES (?, ?, ?, ?, ?, ?)").run(row.source, p.key, row.id, id, missed, lost);
        },
      );
    }
    db.prepare("UPDATE imports SET done = done + 1 WHERE id = ?").run(row.id);
    await new Promise((resolve) => setImmediate(resolve)); // let the page answer visitors meanwhile
  }
}

/** Posts from Instagram and Facebook: the newest that fit, with all their pictures. */
async function addWithPictures(row: ImportRow, options: Options, { archive, posts }: Pick<InstagramFile, "archive" | "posts">): Promise<void> {
  const fresh = posts.filter((p) => !isHere(row.source, p.key));
  // counted before anything is added: posts whose pictures don't fit stay out whole
  const added = Number((db.prepare("SELECT COUNT(*) AS n FROM import_items WHERE import_id = ? AND key NOT LIKE '%/%'").get(row.id) as { n: number }).n);
  const todo = thatFit(fresh, roomLeft()).slice(added ? -Math.max(1, row.total - added) : 0);
  db.prepare("UPDATE imports SET total = ?, done = ? WHERE id = ?").run(added + todo.length, added, row.id);

  for (const p of todo) {
    if (getImport(row.id)?.state !== "running") return;
    const kept = [];
    for (const name of p.media) kept.push(name ? await keepFile(archive, name) : null);
    const media = kept.filter((m) => m != null);
    if (media.length || (p.body && row.source === "facebook")) {
      // a clip is a post of its own here: one among pictures follows them, as a thread
      const photos = media.filter((m) => !m.clip);
      const parts = [...(photos.length || !media.length ? [photos] : []), ...media.filter((m) => m.clip).map((m) => [m])];
      let first: string | null = null;
      for (const [i, part] of parts.entries()) {
        const id: string = importPost(
          {
            kind: !part.length ? "note" : part[0].clip ? "video" : "photo",
            body: i === 0 ? p.body : "",
            publishedAt: p.date,
            visibility: options.visibility,
            archived: p.archived,
            language: options.language,
            follows: first,
            media: part.map((m) => ({ id: m.id, alt_text: null, width: null, height: null })),
          },
          (postId) => {
            db.prepare("INSERT OR REPLACE INTO import_items (source, key, import_id, post_id, draft, missed, lost) VALUES (?, ?, ?, ?, ?, ?, 0)").run(row.source, i === 0 ? p.key : `${p.key}/${i + 1}`, row.id, postId, p.archived ? 1 : 0, i === 0 ? kept.length - media.length : 0);
          },
        );
        first ??= id;
      }
    } else db.prepare("UPDATE imports SET skipped_json = json_insert(skipped_json, '$[#]', ?) WHERE id = ?").run(p.date, row.id);
    db.prepare("UPDATE imports SET done = done + 1 WHERE id = ?").run(row.id);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

export type Result = {
  published: number;
  drafts: number;
  /** essays that miss a picture, or something that has no place in an essay here */
  gaps: { id: string; title: string; missed: number; lost: number; href: string }[];
};

/** What an import brought and is still here. */
export function importResult(id: string): Result {
  const rows = db
    .prepare(
      `SELECT p.id, p.kind, p.title, p.body, p.slug, p.published_at, i.missed, i.lost FROM import_items i JOIN posts p ON p.id = i.post_id
       WHERE i.import_id = ? ORDER BY COALESCE(p.published_at, p.created_at) DESC`,
    )
    .all(id) as { id: string; kind: string; title: string | null; body: string; slug: string | null; published_at: string | null; missed: number; lost: number }[];
  return {
    published: rows.filter((r) => r.published_at).length,
    drafts: rows.filter((r) => !r.published_at).length,
    gaps: rows
      .filter((r) => r.missed || r.lost)
      .map((r) => ({ id: r.id, title: r.title ?? (r.body.replace(/\s+/g, " ").slice(0, 80) || "A post without words"), missed: Number(r.missed), lost: Number(r.lost), href: r.kind !== "article" ? `/posts/${r.id}` : r.published_at && r.slug ? `/a/${r.slug}` : `/write/${r.id}` })),
  };
}

/** Take back everything an import added. A draft she has published since stays: that was her doing. */
export async function undoImport(id: string): Promise<boolean> {
  const row = getImport(id);
  if (!row || (row.state !== "done" && row.state !== "failed")) return false;
  const items = db.prepare("SELECT i.post_id, i.draft, p.published_at FROM import_items i JOIN posts p ON p.id = i.post_id WHERE i.import_id = ?").all(id) as {
    post_id: string;
    draft: number;
    published_at: string | null;
  }[];
  for (const item of items) {
    if (item.draft && item.published_at) continue;
    deletePostRows(item.post_id);
    db.prepare("DELETE FROM import_items WHERE post_id = ?").run(item.post_id);
    await new Promise((resolve) => setImmediate(resolve)); // thousands of posts take a while
  }
  db.prepare("UPDATE imports SET state = 'undone' WHERE id = ?").run(id);
  return true;
}

/** Where an essay's old address (/p/{name}) leads now. */
export function addressOfOldName(name: string): string | null {
  const row = db
    .prepare("SELECT p.slug FROM import_items i JOIN posts p ON p.id = i.post_id WHERE i.old_name = ? AND p.slug IS NOT NULL AND p.published_at IS NOT NULL LIMIT 1")
    .get(name) as { slug: string } | undefined;
  return row ? `/a/${row.slug}` : null;
}
