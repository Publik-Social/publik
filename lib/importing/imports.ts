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
import { normalizeLanguage } from "@/lib/language-list";
import { deletePostRows } from "@/lib/posts";
import { visibilityForNewPost, type Visibility } from "@/lib/privacy";
import { fetchPicture } from "@/lib/importing/pictures";
import { NotSubstack, readSubstack, substackLink, type SubstackEssay } from "@/lib/importing/substack";
import { convertSubstackHtml } from "@/lib/importing/substack-html";

export type Source = "substack";
export type ImportState = "checked" | "running" | "done" | "failed" | "undone";

export type Summary = {
  published: number;
  subscribers: number;
  paying: number;
  drafts: number;
  /** already here from an earlier import */
  here: number;
  pictures: number;
  podcasts: number;
  threads: number;
  pages: number;
  empty: number;
  first: string | null;
  last: string | null;
  host: string | null;
};

export type Options = { visibility: Visibility; language: string | null; host: string | null };

export type ImportRow = {
  id: string;
  source: Source;
  state: ImportState;
  file: string | null;
  summary: Summary;
  options: Options | null;
  total: number;
  done: number;
  created_at: string;
  finished_at: string | null;
  /** titles of what was too long to save */
  skipped: string[];
};

/** where files wait: beside the database, like the other temporary files there */
export const DATA_DIR = path.dirname(UPLOAD_DIR);
const WAITING = /^\.bring-[0-9a-f]{16}\.zip$/;
export const waitingFile = () => path.join(DATA_DIR, `.bring-${randomBytes(8).toString("hex")}.zip`);
const FORGET_MS = 24 * 60 * 60 * 1000;
const MAX_TRIES = 3;

function toRow(row: Record<string, unknown> | undefined): ImportRow | null {
  if (!row) return null;
  return {
    id: String(row.id),
    source: row.source as Source,
    state: row.state as ImportState,
    file: (row.file as string | null) ?? null,
    summary: JSON.parse(String(row.summary_json)) as Summary,
    options: row.options_json ? (JSON.parse(String(row.options_json)) as Options) : null,
    total: Number(row.total),
    done: Number(row.done),
    created_at: String(row.created_at),
    finished_at: (row.finished_at as string | null) ?? null,
    skipped: JSON.parse(String(row.skipped_json)) as string[],
  };
}

export const getImport = (id: string): ImportRow | null => toRow(db.prepare("SELECT * FROM imports WHERE id = ?").get(id) as Record<string, unknown> | undefined);

/** Finished imports, newest first. */
export const pastImports = (): ImportRow[] =>
  (db.prepare("SELECT * FROM imports WHERE state = 'done' ORDER BY finished_at DESC").all() as Record<string, unknown>[]).map((r) => toRow(r)!);

export const runningImport = (): ImportRow | null => toRow(db.prepare("SELECT * FROM imports WHERE state = 'running' LIMIT 1").get() as Record<string, unknown> | undefined);

const HERE = db.prepare("SELECT i.post_id FROM import_items i JOIN posts p ON p.id = i.post_id WHERE i.source = ? AND i.key = ?");
const isHere = (source: Source, key: string) => HERE.get(source, key) != null;

async function forget(row: ImportRow): Promise<void> {
  if (row.file) await rm(path.join(DATA_DIR, path.basename(row.file)), { force: true });
  db.prepare("DELETE FROM imports WHERE id = ? AND state = 'checked'").run(row.id);
}

/** Read a file that just arrived and remember what's in it. The file is deleted when it isn't usable. */
export async function checkImport(file: string): Promise<{ ok: true; id: string } | { ok: false; error: "not-substack" | "nothing" }> {
  let found;
  try {
    found = await readSubstack(file);
  } catch (error) {
    if (!(error instanceof NotSubstack)) console.error("[import] couldn't read the file:", error);
    await rm(file, { force: true });
    return { ok: false, error: "not-substack" };
  }
  const { essays, left, host } = found;
  if (essays.length === 0) {
    await rm(file, { force: true });
    return { ok: false, error: "nothing" };
  }
  const fresh = essays.filter((e) => !isHere("substack", e.key));
  const count = (who: SubstackEssay["who"]) => fresh.filter((e) => e.who === who).length;
  const dates = fresh.map((e) => e.date).filter((d): d is string => d != null).sort();
  const summary: Summary = {
    published: count("public"),
    subscribers: count("subscribers"),
    paying: count("paying"),
    drafts: count("draft"),
    here: essays.length - fresh.length,
    pictures: fresh.reduce((n, e) => n + e.pictures.length, 0),
    ...left,
    first: dates[0] ?? null,
    last: dates.at(-1) ?? null,
    host,
  };
  // one waiting file at a time: a new one takes its place
  for (const old of db.prepare("SELECT * FROM imports WHERE state = 'checked'").all() as Record<string, unknown>[]) await forget(toRow(old)!);
  const id = randomBytes(8).toString("hex");
  db.prepare("INSERT INTO imports (id, source, state, file, summary_json, total) VALUES (?, 'substack', 'checked', ?, ?, ?)").run(id, path.basename(file), JSON.stringify(summary), fresh.length);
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
    const file = path.join(DATA_DIR, path.basename(row.file));
    try {
      await addSubstack(row, row.options, file);
      db.prepare("UPDATE imports SET state = 'done', file = NULL, finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(id);
      await rm(file, { force: true });
    } catch (error) {
      console.error("[import] stopped:", error);
      // the clock tries again; after that, what arrived can be kept or undone
      if (tries.tries >= MAX_TRIES) {
        db.prepare("UPDATE imports SET state = 'failed', file = NULL, finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(id);
        await rm(file, { force: true });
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
  const known = new Set((db.prepare("SELECT file FROM imports WHERE file IS NOT NULL").all() as { file: string }[]).map((r) => r.file));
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

async function addSubstack(row: ImportRow, options: Options, file: string): Promise<void> {
  const { essays } = await readSubstack(file);
  const todo = essays.filter((e) => !isHere("substack", e.key)).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

  // after a restart: count from what's already here
  db.prepare("UPDATE imports SET done = MAX(0, total - ?), skipped_json = '[]' WHERE id = ?").run(todo.length, row.id);

  // every essay's address first, so an essay can link to a later one
  const addresses = new Map<string, string>();
  const taken = new Set<string>();
  for (const r of db.prepare("SELECT i.old_name, p.slug FROM import_items i JOIN posts p ON p.id = i.post_id WHERE i.source = 'substack' AND i.old_name IS NOT NULL AND p.slug IS NOT NULL").all() as { old_name: string; slug: string }[]) {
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
    const to = substackLink(href);
    const slug = to && options.host && to.host === options.host ? addresses.get(to.name) : undefined;
    return slug ? `/a/${slug}` : null;
  };

  for (const e of todo) {
    // undone or gone meanwhile
    if (getImport(row.id)?.state !== "running") return;
    const own = new Map<string, string>();
    let missed = 0;
    await some(e.pictures, 4, async (src) => {
      const result = await fetchPicture(src);
      if ("id" in result) own.set(src, result.id);
      else missed++;
    });
    const made = convertSubstackHtml(e.html, { picture: (src) => (own.has(src) ? `/api/media/${own.get(src)}` : null), link });
    // an essay that is only a picture keeps it as its text, not as its cover
    const onlyCover = made.cover != null && !made.html.trim();
    const save = (open: boolean) =>
      importArticle(
        {
          title: e.title,
          subtitle: e.subtitle,
          html: onlyCover ? made.cover!.figure : made.html,
          coverId: onlyCover ? null : (made.cover?.address.replace("/api/media/", "") ?? null),
          slug: open ? (addresses.get(e.name) ?? null) : null,
          publishedAt: open ? e.date : null,
          writtenAt: e.date,
          visibility: e.who === "public" ? options.visibility : e.who === "draft" && e.forEveryone ? visibilityForNewPost() : "private",
          language: options.language,
        },
        (id) => {
          db.prepare("INSERT OR REPLACE INTO import_items (source, key, import_id, post_id, old_name, draft, missed, lost) VALUES ('substack', ?, ?, ?, ?, ?, ?, ?)").run(
            e.key, row.id, id, e.name, open ? 0 : 1, missed, made.lost,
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
      `SELECT p.id, p.title, p.slug, p.published_at, i.missed, i.lost FROM import_items i JOIN posts p ON p.id = i.post_id
       WHERE i.import_id = ? ORDER BY COALESCE(p.published_at, p.created_at) DESC`,
    )
    .all(id) as { id: string; title: string; slug: string | null; published_at: string | null; missed: number; lost: number }[];
  return {
    published: rows.filter((r) => r.published_at).length,
    drafts: rows.filter((r) => !r.published_at).length,
    gaps: rows
      .filter((r) => r.missed || r.lost)
      .map((r) => ({ id: r.id, title: r.title, missed: Number(r.missed), lost: Number(r.lost), href: r.published_at && r.slug ? `/a/${r.slug}` : `/write/${r.id}` })),
  };
}

/** Take back everything an import added. A draft she has published since stays: that was her doing. */
export function undoImport(id: string): boolean {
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
