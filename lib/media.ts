/**
 * Minimal media pipeline (issue #2): browser compresses, uploads binary here
 * (route handlers have no server-action body limit), files live until a real
 * volume/S3 backend lands. Alt text is attached at publish time.
 */
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { db, newId } from "@/db/client";

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
const MAX_BYTES = 20 * 1024 * 1024; // 20 MB raw upload cap
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export async function uploadImage(file: File): Promise<{ id: string } | { error: string; status: number }> {
  if (!file.type.startsWith("image/") || !(file.type in EXT)) {
    return { error: `unsupported image type: ${file.type || "unknown"}`, status: 415 };
  }
  if (file.size > MAX_BYTES) {
    return { error: `image is ${Math.round(file.size / 1024 / 1024)}MB — the cap is 20MB`, status: 413 };
  }
  const id = newId();
  const ext = EXT[file.type];
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, `${id}.${ext}`), Buffer.from(await file.arrayBuffer()));
  db.prepare(
    "INSERT INTO media (id, media_type, mime, path) VALUES (?, 'image', ?, ?)",
  ).run(id, file.type, `/api/media/${id}`);
  return { id };
}

/**
 * Serve an uploaded file by id (seed rows with data: URIs never pass through
 * here). Disk files carry an extension; the URL doesn't — match by prefix.
 */
export function findMedia(id: string): { row: { mime: string; path: string }; file: string } | null {
  const row = db
    .prepare("SELECT mime, path FROM media WHERE id = ?")
    .get(id) as { mime: string; path: string } | undefined;
  if (!row || !row.path.startsWith("/api/media/")) return null;
  const base = path.basename(id); // id is the filename stem
  const names = existsSync(UPLOAD_DIR) ? readdirSync(UPLOAD_DIR).filter((f) => f.startsWith(`${base}.`)) : [];
  if (names.length === 0) return null;
  const file = path.join(UPLOAD_DIR, names[0]);
  if (!file.startsWith(UPLOAD_DIR)) return null;
  return { row, file };
}

export function deleteMedia(id: string): boolean {
  const found = findMedia(id);
  if (!found) return false;
  // only detachable if not yet attached to a published post
  const attached = db.prepare("SELECT post_id FROM media WHERE id = ?").get(id) as { post_id: string | null };
  if (attached.post_id != null) return false;
  void unlink(found.file).catch(() => {});
  db.prepare("DELETE FROM media WHERE id = ?").run(id);
  return true;
}

export function uploadDirForDebug(): string {
  return UPLOAD_DIR;
}
void uploadDirForDebug;
