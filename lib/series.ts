/**
 * Essays that belong together. A series is read in order, a subject has the
 * newest first, and "Start here" is the few she'd give somebody new. Drafts
 * can be in one: they show once they're published, for everyone.
 */
import { db, newId, setUpTables, transaction } from "@/db/client";
import { readingMinutes, slugify } from "@/lib/articles";
import { START_NAME, type SeriesForm, type SeriesKind } from "@/lib/series-shape";

setUpTables(() => {
  db.exec(`
  CREATE TABLE IF NOT EXISTS series (
    id         TEXT PRIMARY KEY,
    slug       TEXT NOT NULL UNIQUE,
    kind       TEXT NOT NULL CHECK (kind IN ('series', 'subject', 'start')),
    name       TEXT NOT NULL,
    line       TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );
  CREATE TABLE IF NOT EXISTS series_essays (
    series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
    post_id   TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    position  INTEGER NOT NULL,
    PRIMARY KEY (series_id, post_id)
  );
  CREATE INDEX IF NOT EXISTS series_essays_post ON series_essays(post_id);
`);
});

type Row = { id: string; slug: string; kind: SeriesKind; name: string; line: string };
export type SeriesEssay = { id: string; slug: string; title: string; subtitle: string | null; cover: string | null; published_at: string; paid: boolean; minutes: number };
export type Series = Row & { essays: SeriesEssay[] };

const OPEN = "p.kind = 'article' AND p.published_at IS NOT NULL AND p.slug IS NOT NULL AND p.archived_at IS NULL AND p.visibility = 'public'";

/** With what everyone may read, in the order it's meant to be read. */
function full(row: Row): Series {
  const essays = db
    .prepare(
      `SELECT p.id, p.slug, p.title, p.subtitle, p.cover_media_id AS cover, p.published_at, p.rest_html IS NOT NULL AS paid, p.content_html || COALESCE(p.rest_html, '') AS html
         FROM series_essays e JOIN posts p ON p.id = e.post_id
        WHERE e.series_id = ? AND ${OPEN}
        ORDER BY ${row.kind === "subject" ? "p.published_at DESC" : "e.position"}`,
    )
    .all(row.id) as (Omit<SeriesEssay, "paid" | "minutes"> & { paid: number; html: string | null })[];
  return { ...row, essays: essays.map(({ html, ...e }) => ({ ...e, title: e.title || "Untitled", paid: e.paid === 1, minutes: readingMinutes(html ?? "") })) };
}

const COLUMNS = "id, slug, kind, name, line";
const ORDER = "ORDER BY kind = 'start' DESC, created_at DESC";

/** Every one of them, also the empty: for Manage and the export. */
export const allSeries = (): Series[] => (db.prepare(`SELECT ${COLUMNS} FROM series ${ORDER}`).all() as Row[]).map(full);

/** Those with something to read in. */
export const openSeries = (): Series[] => allSeries().filter((s) => s.essays.length > 0);

export function seriesBySlug(slug: string): Series | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM series WHERE slug = ?`).get(slug) as Row | undefined;
  return row ? full(row) : null;
}

export function seriesForm(id: string): (SeriesForm & { slug: string }) | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM series WHERE id = ?`).get(id) as Row | undefined;
  if (!row) return null;
  const essays = (db.prepare("SELECT post_id FROM series_essays WHERE series_id = ? ORDER BY position").all(id) as { post_id: string }[]).map((e) => e.post_id);
  return { slug: row.slug, name: row.name, line: row.line, kind: row.kind, essays };
}

export const startHereId = (): string | null => (db.prepare("SELECT id FROM series WHERE kind = 'start'").get() as { id: string } | undefined)?.id ?? null;

function freeSlug(name: string, kind: SeriesKind): string {
  const start = slugify(START_NAME);
  const base = kind === "start" ? start : slugify(name);
  const taken = db.prepare("SELECT 1 FROM series WHERE slug = ?");
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (kind !== "start" && slug === start) continue;
    if (!taken.get(slug)) return slug;
  }
}

/** Saves it, new or not, and gives its id. The address stays what it was first. Null when it's gone. */
export function saveSeries(id: string | null, form: SeriesForm): string | null {
  const known = id ? seriesForm(id) : null;
  if (id && !known) return null;
  // there is one Start here, and it stays what it is
  const kind = known?.kind === "start" ? "start" : known && form.kind === "start" ? known.kind : form.kind;
  if (!known && kind === "start" && startHereId()) return null;
  const at = id ?? newId();
  transaction(() => {
    if (known) db.prepare("UPDATE series SET name = ?, line = ?, kind = ? WHERE id = ?").run(form.name, form.line, kind, at);
    else db.prepare("INSERT INTO series (id, slug, kind, name, line) VALUES (?, ?, ?, ?, ?)").run(at, freeSlug(form.name, kind), kind, form.name, form.line);
    db.prepare("DELETE FROM series_essays WHERE series_id = ?").run(at);
    const add = db.prepare("INSERT INTO series_essays (series_id, post_id, position) SELECT ?, id, ? FROM posts WHERE id = ? AND kind = 'article'");
    form.essays.forEach((post, i) => add.run(at, i, post));
  });
  return at;
}

/** The essays in it stay. */
export const deleteSeries = (id: string): void => void db.prepare("DELETE FROM series WHERE id = ?").run(id);

/** Essays she can put in one: everything she's written in Publik, drafts too. */
export function essaysToChoose(): { id: string; title: string; draft: boolean; cover: string | null }[] {
  return (
    db
      .prepare(
        `SELECT id, title, published_at IS NULL AS draft, cover_media_id AS cover FROM posts
          WHERE kind = 'article' AND content_html IS NOT NULL AND archived_at IS NULL AND (published_at IS NULL OR visibility = 'public')
          ORDER BY published_at IS NULL DESC, COALESCE(published_at, created_at) DESC`,
      )
      .all() as { id: string; title: string | null; draft: number; cover: string | null }[]
  ).map((e) => ({ id: e.id, title: e.title || "Untitled", draft: e.draft === 1, cover: e.cover }));
}

export type Place = { slug: string; name: string; part: number; of: number; next: SeriesEssay | null };

/** Where an essay stands in the series it's part of. Subjects and Start here have no parts. */
export function placeInSeries(post: string): Place | null {
  const rows = db.prepare(`SELECT s.id, s.slug, s.kind, s.name, s.line FROM series s JOIN series_essays e ON e.series_id = s.id WHERE e.post_id = ? AND s.kind = 'series' ORDER BY s.created_at DESC`).all(post) as Row[];
  for (const row of rows) {
    const { essays } = full(row);
    const at = essays.findIndex((e) => e.id === post);
    if (at >= 0 && essays.length > 1) return { slug: row.slug, name: row.name, part: at + 1, of: essays.length, next: essays[at + 1] ?? null };
  }
  return null;
}
