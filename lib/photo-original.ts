/**
 * Print-quality originals: the full-size file beside a photo's 1600 px copy,
 * kept when she asks for it in the composer. Only she can fetch it
 * (app/api/media/[id]/original); every page and every other server gets the
 * smaller copy.
 *
 * Stored as uploads/{id}-original.{ext}. findMedia looks for "{id}." and so
 * never serves one by accident.
 *
 * A camera file also says where and when it was taken, and by which device.
 * All of that is taken out before the file is saved, without re-encoding
 * the picture. The colour profile and which way is up stay.
 */
import { unlinkSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db, UPLOAD_DIR } from "@/db/client";
import { hasRoomFor } from "@/lib/storage";

export const ORIGINAL_MAX_BYTES = 40 * 1024 * 1024;

type Failure = { error: string; status: number };

/** Keep `data` as the original of an uploaded photo that isn't posted yet. */
export async function saveOriginal(id: string, data: Buffer): Promise<{ ok: true } | Failure> {
  const row = db.prepare("SELECT media_type, post_id FROM media WHERE id = ?").get(id) as { media_type: string; post_id: string | null } | undefined;
  if (!row || row.media_type !== "image" || row.post_id != null) return { error: "That photo isn't here any more.", status: 404 };
  const clean = cleanPhoto(data);
  if (!clean) return { error: "The full-size photo couldn't be read.", status: 415 };
  if (!hasRoomFor(clean.data.length)) return { error: "There isn't room for the full-size photo: your storage is almost full.", status: 507 };
  const name = `${id}-original.${clean.ext}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), clean.data);
  // removed or posted while the file was being written: don't leave it behind
  if (Number(db.prepare("UPDATE media SET original = ? WHERE id = ? AND post_id IS NULL").run(name, id).changes) !== 1) {
    removeFile(name);
    return { error: "That photo isn't here any more.", status: 404 };
  }
  return { ok: true };
}

/** Where a photo's original is on disk, or null when only the smaller copy was kept. */
export function findOriginal(id: string): { file: string; name: string; mime: string } | null {
  const row = db.prepare("SELECT original FROM media WHERE id = ?").get(id) as { original: string | null } | undefined;
  if (!row?.original) return null;
  const name = path.basename(row.original);
  return { file: path.join(UPLOAD_DIR, name), name, mime: name.endsWith(".png") ? "image/png" : "image/jpeg" };
}

/** Delete the original and keep the photo. Leaves posted photos alone. */
export function dropOriginal(id: string): boolean {
  const found = findOriginal(id);
  if (!found) return false;
  if (Number(db.prepare("UPDATE media SET original = NULL WHERE id = ? AND post_id IS NULL").run(id).changes) !== 1) return false;
  removeFile(found.name);
  return true;
}

function removeFile(name: string): void {
  try {
    unlinkSync(path.join(UPLOAD_DIR, name));
  } catch {} // already gone
}

/** The same picture without its metadata; null when it isn't a readable JPEG or PNG. */
export function cleanPhoto(data: Buffer): { data: Buffer; ext: "jpg" | "png" } | null {
  if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) {
    const jpeg = cleanJpeg(data);
    return jpeg && { data: jpeg, ext: "jpg" };
  }
  if (data.subarray(0, 8).equals(PNG_SIGNATURE)) {
    const png = cleanPng(data);
    return png && { data: png, ext: "png" };
  }
  return null;
}

/**
 * Copies the segments that make up the picture and stops at its end, so
 * what phones append after it (a motion clip, a second picture with its own
 * location) goes too.
 */
function cleanJpeg(data: Buffer): Buffer | null {
  const parts: Buffer[] = [];
  let orientation = 1;
  let scanned = false;
  let at = 2;
  while (at < data.length - 1) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1];
    if (marker === 0xff) {
      at++; // padding between segments
      continue;
    }
    if (marker === 0xd9) break;
    if (at + 4 > data.length) return null;
    const end = at + 2 + data.readUInt16BE(at + 2);
    if (end < at + 4 || end > data.length) return null;
    const segment = data.subarray(at, end);
    const body = segment.subarray(4);
    if (marker === 0xe1 && body.toString("latin1", 0, 6) === "Exif\0\0") orientation = exifOrientation(body.subarray(6)) ?? orientation;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const needed =
      marker === 0xe0 || // JFIF
      marker === 0xee || // Adobe: how the colours are stored
      (marker === 0xe2 && body.toString("latin1", 0, 12) === "ICC_PROFILE\0");
    if ((!isApp && marker !== 0xfe) || needed) parts.push(segment);
    at = end;
    if (marker === 0xda) {
      // the picture data runs to the next real marker (FF00 and FFD0-D7 belong to it)
      scanned = true;
      let stop = at;
      for (;;) {
        stop = data.indexOf(0xff, stop);
        if (stop < 0 || stop + 1 >= data.length) {
          stop = data.length;
          break;
        }
        const next = data[stop + 1];
        if (next !== 0x00 && !(next >= 0xd0 && next <= 0xd7)) break;
        stop += 2;
      }
      parts.push(data.subarray(at, stop));
      at = stop;
    }
  }
  if (!scanned) return null;
  const turned = orientation > 1 ? [orientationSegment(orientation)] : [];
  return Buffer.concat([Buffer.from([0xff, 0xd8]), ...turned, ...parts, Buffer.from([0xff, 0xd9])]);
}

/** Reads the one Exif tag that matters for showing the photo: 1-8, or null. */
function exifOrientation(tiff: Buffer): number | null {
  if (tiff.length < 14) return null;
  const little = tiff.toString("latin1", 0, 2) === "II";
  const u16 = (i: number) => (little ? tiff.readUInt16LE(i) : tiff.readUInt16BE(i));
  const ifd = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  if (ifd + 2 > tiff.length) return null;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(entry) !== 0x0112) continue;
    const value = u16(entry + 8);
    return value >= 1 && value <= 8 ? value : null;
  }
  return null;
}

/** An Exif segment that says which way is up, and nothing else. */
function orientationSegment(orientation: number): Buffer {
  const out = Buffer.alloc(36);
  out.writeUInt16BE(0xffe1, 0);
  out.writeUInt16BE(34, 2);
  out.write("Exif\0\0MM\0*", 4, "latin1");
  out.writeUInt32BE(8, 14); // where the one list of tags starts
  out.writeUInt16BE(1, 18);
  out.writeUInt16BE(0x0112, 20);
  out.writeUInt16BE(3, 22); // a 16-bit number
  out.writeUInt32BE(1, 24);
  out.writeUInt16BE(orientation, 28);
  return out;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** the picture and its colours; not text, times or Exif */
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "iCCP", "sRGB", "gAMA", "cHRM", "cICP", "sBIT", "bKGD", "pHYs"]);

function cleanPng(data: Buffer): Buffer | null {
  const parts: Buffer[] = [PNG_SIGNATURE];
  let at = 8;
  while (at + 12 <= data.length) {
    const end = at + 12 + data.readUInt32BE(at);
    if (end > data.length) return null;
    const type = data.toString("latin1", at + 4, at + 8);
    if (PNG_KEEP.has(type)) parts.push(data.subarray(at, end));
    if (type === "IEND") return Buffer.concat(parts);
    at = end;
  }
  return null;
}
