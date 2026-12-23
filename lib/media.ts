/**
 * Minimal media pipeline (issue #2): browser compresses, uploads binary here
 * (route handlers have no server-action body limit), files live until a real
 * volume/S3 backend lands. Alt text is attached at publish time.
 */
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { existsSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { db, UPLOAD_DIR } from "@/db/client";
import { newMediaId } from "@/lib/media-id";
import { dropOriginal } from "@/lib/photo-original";
import { getSetting, setSetting, profileMediaIds } from "@/lib/settings";
import { sweepOrphanMedia } from "@/lib/media-sweep";
import { hasRoomFor } from "@/lib/storage";
import { videoSize } from "@/lib/video-size";

const IMAGE_MAX_BYTES = 20 * 1024 * 1024; // 20 MB raw upload cap
const VIDEO_MAX_BYTES = 50 * 1024 * 1024; // 50 MB clip cap (no server transcoding — brief §5)
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export async function uploadMedia(file: File): Promise<{ id: string } | { error: string; status: number }> {
  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (!isImage && !isVideo) {
    return { error: `unsupported media type: ${file.type || "unknown"}`, status: 415 };
  }
  const cap = isVideo ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;
  if (file.size > cap) {
    return {
      error: `file is ${Math.round(file.size / 1024 / 1024)}MB — the cap is ${Math.round(cap / 1024 / 1024)}MB`,
      status: 413,
    };
  }
  if (!(file.type in EXT)) {
    return { error: `unsupported ${isVideo ? "video" : "image"} format: ${file.type}`, status: 415 };
  }
  if (!hasRoomFor(file.size)) {
    return {
      error: `There isn't room for this ${isVideo ? "video" : "photo"}: your storage is full. See Settings, Account.`,
      status: 507,
    };
  }
  const id = newMediaId();
  const ext = EXT[file.type];
  await mkdir(UPLOAD_DIR, { recursive: true });
  const saved = path.join(UPLOAD_DIR, `${id}.${ext}`);
  await writeFile(saved, Buffer.from(await file.arrayBuffer()));
  // the composer sends a clip's size along when it publishes; an import can't
  const size = isVideo ? videoSize(saved) : null;
  db.prepare(
    "INSERT INTO media (id, media_type, mime, path, width, height) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, isVideo ? "video" : "image", file.type, `/api/media/${id}`, size?.width ?? null, size?.height ?? null);
  maybeSweepOrphans();
  return { id };
}

const SWEEP_EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * Opportunistic cleanup of abandoned composer uploads (no cron in v1):
 * runs after an upload, at most every 6 hours, and never fails the upload.
 * Only rows unattached for 24 h+ go — see lib/media-sweep.
 */
export function maybeSweepOrphans(): void {
  try {
    const last = Date.parse(getSetting("media_swept_at") ?? "");
    if (Number.isFinite(last) && Date.now() - last < SWEEP_EVERY_MS) return;
    setSetting("media_swept_at", new Date().toISOString());
    const swept = sweepOrphanMedia(db, UPLOAD_DIR, { excludeIds: profileMediaIds() });
    if (swept.rows.length + swept.strays.length > 0) {
      console.info(
        `[media] swept ${swept.rows.length} orphan upload(s) + ${swept.strays.length} stray file(s), ${Math.round(swept.bytes / 1024)} KB`,
      );
    }
  } catch (e) {
    console.warn("[media] orphan sweep failed:", e);
  }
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

/** False for a file in a direct message, or in a followers-only or unpublished post. Files in no post (her portrait, covers) are open. */
export function inOpenPost(id: string): boolean {
  const post = db
    .prepare(
      `SELECT m.direct_id, m.post_id, p.visibility, p.published_at, instr(p.rest_html, '/api/media/' || m.id || '"') > 0 AS behind
       FROM media m LEFT JOIN posts p ON p.id = m.post_id WHERE m.id = ?`,
    )
    .get(id) as { direct_id: string | null; post_id: string | null; visibility: string; published_at: string | null; behind: number | null } | undefined;
  // a picture for supporters: their email shows it without a sign-in, so it stays reachable, but uncached
  if (post?.direct_id || post?.behind) return false;
  return !post?.post_id || (post.visibility !== "private" && post.published_at != null);
}

export function deleteMedia(id: string): boolean {
  // the live profile avatar/header are needed elsewhere — settings clears the
  // key before saving a replacement, and this route stays out of its way
  if (profileMediaIds().includes(id)) return false;
  const found = findMedia(id);
  if (!found) return false;
  // only detachable if not yet attached to a published post
  const attached = db.prepare("SELECT post_id, direct_id FROM media WHERE id = ?").get(id) as { post_id: string | null; direct_id: string | null };
  if (attached.post_id != null || attached.direct_id != null) return false;
  dropOriginal(id);
  void unlink(found.file).catch(() => {});
  db.prepare("DELETE FROM media WHERE id = ?").run(id);
  return true;
}

/** Delete the photos of a direct message, files and all (lib/direct). */
export function deleteDirectMedia(messageId: string): void {
  const photos = db.prepare("SELECT id FROM media WHERE direct_id = ?").all(messageId) as { id: string }[];
  for (const { id } of photos) {
    const found = findMedia(id);
    if (found) {
      try {
        unlinkSync(found.file);
      } catch {
        // already gone
      }
    }
  }
  db.prepare("DELETE FROM media WHERE direct_id = ?").run(messageId);
}

export function uploadDirForDebug(): string {
  return UPLOAD_DIR;
}
void uploadDirForDebug;
