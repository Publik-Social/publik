/**
 * "Start from a download" (issue #12): load a file made by "Download
 * everything" (lib/export.ts) into a fresh install, from its setup screen.
 *
 * The downloaded database is attached and every table is copied over the
 * new one's, column by column, so a download from an older Publik still
 * loads (columns it lacks keep their defaults). Sign-in sessions are never
 * carried over. Uploads are written next to the database. The running
 * server keeps its database connection, so nothing needs a restart.
 *
 * Only while setup is still open: an install that has an owner can't be
 * overwritten this way.
 */
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { db, UPLOAD_DIR } from "@/db/client";
import { HANDLE_KEY } from "@/lib/config";
import { getSetting, setSetting } from "@/lib/settings";
import { validHandle } from "@/lib/setup";
import { listTar } from "@/lib/tar";

const DATA_DIR = path.dirname(UPLOAD_DIR);
/** uploads are named {media id}.{ext}; anything else in the archive is ignored */
const UPLOAD_NAME = /^[A-Za-z0-9_-]+\.[A-Za-z0-9]{1,5}$/;
const SKIP_TABLES = new Set(["sessions", "known_devices"]);

export type ImportResult = { ok: true; posts: number; uploads: number } | { ok: false; error: "not-a-download" | "no-database" };

async function extract(archive: string, offset: number, size: number, to: string): Promise<void> {
  if (size === 0) {
    await pipeline(async function* () {}, createWriteStream(to));
    return;
  }
  await pipeline(createReadStream(archive, { start: offset, end: offset + size - 1 }), createWriteStream(to));
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

function mergeDatabase(file: string): void {
  db.exec("PRAGMA foreign_keys = OFF");
  db.prepare("ATTACH DATABASE ? AS src").run(file);
  try {
    const tables = (db.prepare("SELECT name FROM src.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[])
      .map((t) => t.name)
      .filter((name) => !SKIP_TABLES.has(name));
    db.exec("BEGIN");
    try {
      for (const table of tables) {
        let here = (db.prepare(`PRAGMA main.table_info(${quote(table)})`).all() as { name: string }[]).map((c) => c.name);
        if (!here.length) {
          // a table this install hasn't made yet (Fedify makes its own on first use): make it as the download had it
          const made = db.prepare("SELECT sql FROM src.sqlite_master WHERE type = 'table' AND name = ?").get(table) as { sql: string } | undefined;
          if (!made?.sql) continue;
          db.exec(made.sql);
          here = (db.prepare(`PRAGMA main.table_info(${quote(table)})`).all() as { name: string }[]).map((c) => c.name);
        }
        const there = new Set((db.prepare(`PRAGMA src.table_info(${quote(table)})`).all() as { name: string }[]).map((c) => c.name));
        const cols = here.filter((c) => there.has(c)).map(quote).join(", ");
        db.exec(`DELETE FROM main.${quote(table)}`);
        db.exec(`INSERT INTO main.${quote(table)} (${cols}) SELECT ${cols} FROM src.${quote(table)}`);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.exec("DETACH DATABASE src");
    db.exec("PRAGMA foreign_keys = ON");
  }
}

/** Load a download, already saved to disk at `archive`. */
export async function importArchive(archive: string): Promise<ImportResult> {
  let entries;
  try {
    entries = await listTar(archive);
  } catch {
    return { ok: false, error: "not-a-download" };
  }
  // names start with the download's own folder ("publik-sam-2026-12-20/"); drop it
  const inner = entries.map((e) => ({ ...e, rel: e.name.split("/").slice(1).join("/") }));
  const database = inner.find((e) => e.rel === "publik.db");
  if (!database) return { ok: false, error: inner.length ? "no-database" : "not-a-download" };

  const copy = path.join(DATA_DIR, `.import-${randomBytes(6).toString("hex")}.db`);
  try {
    await extract(archive, database.offset, database.size, copy);
    mergeDatabase(copy);
  } finally {
    await rm(copy, { force: true });
  }

  // downloads made before 2026-12-23 leave out a username that was set on the
  // server, but their folder is named after it: "publik-sam-2026-12-20"
  if (!getSetting(HANDLE_KEY)) {
    const handle = database.name.split("/")[0].match(/^publik-(.+)-\d{4}-\d{2}-\d{2}$/)?.[1];
    if (handle && validHandle(handle)) setSetting(HANDLE_KEY, handle);
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  let uploads = 0;
  for (const e of inner) {
    const [folder, name, ...rest] = e.rel.split("/");
    if (folder !== "uploads" || rest.length || !name || !UPLOAD_NAME.test(name)) continue;
    await extract(archive, e.offset, e.size, path.join(UPLOAD_DIR, name));
    uploads++;
  }
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM posts").get() as { n: number };
  return { ok: true, posts: n, uploads };
}
