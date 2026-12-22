/**
 * Episodes are far larger than photos, so they arrive in pieces that go
 * straight to disk: the server never holds a whole file in memory, and an
 * upload that loses its connection carries on from the last piece.
 *
 *   start  makes an empty "{id}.mp3.part"
 *   append adds a piece, at exactly the place the file has reached
 *   the last piece checks that it is audio, drops the ".part" and makes the media row
 */
import { createWriteStream } from "node:fs";
import { mkdir, open, rename, rm, stat, truncate, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { db, UPLOAD_DIR } from "@/db/client";
import { isMediaId, newMediaId } from "@/lib/media-id";
import { AUDIO_LIMIT_MB, AUDIO_PIECE_BYTES } from "@/lib/audio-limits";
import { maybeSweepOrphans } from "@/lib/media";
import { hasRoomFor } from "@/lib/storage";

const MIME = { mp3: "audio/mpeg", m4a: "audio/mp4" } as const;
type Ext = keyof typeof MIME;
type Fail = { error: string; status: number };

const isExt = (v: string): v is Ext => v === "mp3" || v === "m4a";
const partOf = (id: string, ext: Ext) => path.join(UPLOAD_DIR, `${id}.${ext}.part`);

export async function startAudio(name: string, size: number): Promise<{ id: string; ext: Ext } | Fail> {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  if (!isExt(ext)) return { error: "Podcast apps play MP3 and M4A files. Save the episode as one of those and try again.", status: 415 };
  if (!Number.isInteger(size) || size <= 0) return { error: "That file is empty.", status: 400 };
  if (size > AUDIO_LIMIT_MB * 1024 * 1024) {
    return { error: `That file is ${Math.round(size / 1024 / 1024)} MB. An episode can be up to ${AUDIO_LIMIT_MB} MB.`, status: 413 };
  }
  if (!hasRoomFor(size)) return { error: "There isn’t room for this episode: your storage is full. See Settings, Account.", status: 507 };
  const id = newMediaId();
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(partOf(id, ext), "");
  maybeSweepOrphans();
  return { id, ext };
}

/** How much of it has arrived, or null when there is no such upload. */
export async function audioProgress(id: string, ext: string): Promise<number | null> {
  if (!isMediaId(id) || !isExt(ext)) return null;
  const size = (file: string) => stat(file).then((s) => s.size, () => null);
  return (await size(partOf(id, ext))) ?? (await size(path.join(UPLOAD_DIR, `${id}.${ext}`)));
}

/** uploads with a piece being written right now: a second copy of it must wait */
const writing = new Set<string>();

export async function appendAudio(
  id: string,
  ext: string,
  { offset, total, body }: { offset: number; total: number; body: ReadableStream<Uint8Array> },
): Promise<{ received: number; done: boolean } | Fail> {
  const received = await audioProgress(id, ext);
  if (received == null || !isExt(ext)) return { error: "This upload is gone. Pick the file again.", status: 404 };
  if (!Number.isInteger(total) || total <= 0 || total > AUDIO_LIMIT_MB * 1024 * 1024) return { error: "bad size", status: 400 };
  if (db.prepare("SELECT 1 FROM media WHERE id = ?").get(id)) return { received, done: true };
  if (offset !== received || writing.has(id)) return { received, done: false };
  const part = partOf(id, ext);
  writing.add(id);
  try {
    let left = Math.min(AUDIO_PIECE_BYTES, total - offset);
    const cap = new Transform({
      transform(chunk: Buffer, _enc, done) {
        left -= chunk.length;
        done(left < 0 ? new Error("piece too large") : null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(body as import("node:stream/web").ReadableStream), cap, createWriteStream(part, { flags: "a" }));
    } catch {
      // a piece that broke off is sent again whole
      await truncate(part, offset);
      return { error: "The connection broke.", status: 400 };
    }
    const now = (await stat(part)).size;
    if (now < total) return { received: now, done: false };
    if (!(await looksLikeAudio(part, ext))) {
      await rm(part, { force: true });
      return { error: "That doesn’t look like an MP3 or M4A file inside. Export it again from your recording app.", status: 415 };
    }
    await rename(part, path.join(UPLOAD_DIR, `${id}.${ext}`));
    db.prepare("INSERT INTO media (id, media_type, mime, path) VALUES (?, 'audio', ?, ?)").run(id, MIME[ext], `/api/media/${id}`);
    return { received: now, done: true };
  } finally {
    writing.delete(id);
  }
}

/** Stop an upload that hasn't finished (a finished one is deleted like any other media). */
export async function dropAudio(id: string, ext: string): Promise<void> {
  if (isMediaId(id) && isExt(ext)) await rm(partOf(id, ext), { force: true });
}

/** The first bytes say what a file is, whatever it is called. */
async function looksLikeAudio(file: string, ext: Ext): Promise<boolean> {
  const head = Buffer.alloc(12);
  const f = await open(file);
  try {
    await f.read(head, 0, 12, 0);
  } finally {
    await f.close();
  }
  if (ext === "m4a") return head.toString("latin1", 4, 8) === "ftyp";
  // an ID3 tag, or straight into the first MPEG layer III frame
  return head.toString("latin1", 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe6) === 0xe2);
}
