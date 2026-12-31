/**
 * Orphan-upload sweep. Media is uploaded before its post exists (the
 * composer stages files), so an abandoned composer leaves rows with
 * post_id NULL and their files behind. This removes them once they are
 * old enough that no composer session can still be using them.
 *
 * Deliberately free of "@/" imports and app singletons — the caller hands
 * in the database and directory — so scripts/sweep-orphan-media.ts can run
 * it directly under node.
 */
import type { DatabaseSync } from "node:sqlite";
import { readdirSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";

export const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;

/** Only files the app itself writes: `{id}.{known ext}` (see uploadMedia), an audio file still arriving (`….part`, lib/audio-upload), and a photo's `{id}-original.{ext}`. */
const UPLOAD_NAME = /^([0-9a-f]{8}|[0-9a-f]{32})(?:-original)?\.(jpg|png|webp|gif|avif|mp4|webm|mov|mp3|m4a)(?:\.part)?$/;

export type SweepResult = {
  rows: { id: string; files: string[]; bytes: number }[];
  strays: { file: string; bytes: number }[];
  bytes: number;
};

function listUploads(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return []; // no uploads yet
  }
}

function sizeOf(file: string): number {
  try {
    return statSync(file).size;
  } catch {
    return 0;
  }
}

export function sweepOrphanMedia(
  db: DatabaseSync,
  dir: string,
  {
    minAgeMs = ORPHAN_MIN_AGE_MS,
    now = Date.now(),
    dryRun = false,
    /** media ids to spare even though unattached — the profile avatar */
    excludeIds = [] as string[],
  } = {},
): SweepResult {
  // created_at is 'YYYY-MM-DDTHH:MM:SSZ'; compare in the same shape
  const cutoff = new Date(now - minAgeMs).toISOString().slice(0, 19) + "Z";
  const names = listUploads(dir);
  const result: SweepResult = { rows: [], strays: [], bytes: 0 };
  const spared = new Set(excludeIds);

  // 1. unattached rows past the cutoff (data: URI seeds never match the path filter)
  const orphans = db
    .prepare("SELECT id FROM media WHERE post_id IS NULL AND direct_id IS NULL AND path LIKE '/api/media/%' AND created_at < ?")
    .all(cutoff) as { id: string }[];
  const deleteRow = db.prepare("DELETE FROM media WHERE id = ? AND post_id IS NULL AND direct_id IS NULL");

  for (const { id } of orphans) {
    if (spared.has(id)) continue;
    const files = names.filter((n) => UPLOAD_NAME.exec(n)?.[1] === id).map((n) => path.join(dir, n));
    const bytes = files.reduce((sum, f) => sum + sizeOf(f), 0);
    if (!dryRun) {
      // attach-vs-sweep race: if the row got a post meanwhile, nothing is deleted and the file stays
      if (Number(deleteRow.run(id).changes) !== 1) continue;
      for (const f of files) {
        try {
          unlinkSync(f);
        } catch {}
      }
    }
    result.rows.push({ id: String(id), files, bytes });
    result.bytes += bytes;
  }

  // 2. stray files: app-named, no row at all, old enough (e.g. a crash between write and insert)
  const hasRow = db.prepare("SELECT 1 FROM media WHERE id = ?");
  const swept = new Set(result.rows.map((r) => r.id));
  for (const name of names) {
    const id = UPLOAD_NAME.exec(name)?.[1];
    if (!id || swept.has(id) || hasRow.get(id)) continue;
    const file = path.join(dir, name);
    let stat;
    try {
      stat = statSync(file);
    } catch {
      continue;
    }
    if (now - stat.mtimeMs < minAgeMs) continue;
    if (!dryRun) {
      try {
        unlinkSync(file);
      } catch {
        continue;
      }
    }
    result.strays.push({ file, bytes: stat.size });
    result.bytes += stat.size;
  }

  return result;
}
