/**
 * How a clip is shaped, read from the file itself. The composer measures a
 * clip in the browser, but one that came in through an import was never
 * played anywhere, so its size has to come from the MP4/MOV header. Kept
 * free of other imports so db/client can use it.
 */
import { closeSync, fstatSync, openSync, readSync } from "node:fs";

/** A header is a few hundred KB at most, even for a long clip. */
const MAX_HEADER = 16 * 1024 * 1024;

type Box = { type: string; start: number; end: number };

/** The boxes inside a stretch of an MP4 file. Stops at the first one that makes no sense. */
function* boxes(data: Buffer, start: number, end: number): Generator<Box> {
  let at = start;
  while (at + 8 <= end) {
    let size = data.readUInt32BE(at);
    let head = 8;
    if (size === 1 && at + 16 <= end) {
      size = Number(data.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) size = end - at;
    if (size < head || at + size > end) return;
    yield { type: data.toString("latin1", at + 4, at + 8), start: at + head, end: at + size };
    at += size;
  }
}

/** The clip's width and height as it plays, turned the way the phone was held. Null when the header can't be read. */
function sizeIn(header: Buffer): { width: number; height: number } | null {
  for (const track of boxes(header, 0, header.length)) {
    if (track.type !== "trak") continue;
    for (const box of boxes(header, track.start, track.end)) {
      if (box.type !== "tkhd") continue;
      // version 1 has longer dates; after them come the turn (a 3x3 matrix) and the size, as 16.16 numbers
      const matrix = box.start + (header[box.start] === 1 ? 52 : 40);
      if (matrix + 44 > box.end) continue;
      const width = Math.round(header.readUInt32BE(matrix + 36) / 65536);
      const height = Math.round(header.readUInt32BE(matrix + 40) / 65536);
      if (!width || !height) continue; // a sound track has no size
      const turned = header.readInt32BE(matrix) === 0 && header.readInt32BE(matrix + 4) !== 0;
      return turned ? { width: height, height: width } : { width, height };
    }
  }
  return null;
}

/** The size of an MP4 or MOV file on disk. Reads only its header, never the picture data. */
export function videoSize(file: string): { width: number; height: number } | null {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const total = fstatSync(fd).size;
    const head = Buffer.alloc(16);
    let at = 0;
    // the header sits first or last in the file; step over everything else
    while (at + 8 <= total) {
      const got = readSync(fd, head, 0, 16, at);
      if (got < 8) return null;
      let size = head.readUInt32BE(0);
      let start = 8;
      if (size === 1 && got === 16) {
        size = Number(head.readBigUInt64BE(8));
        start = 16;
      } else if (size === 0) size = total - at;
      if (size < start) return null;
      if (head.toString("latin1", 4, 8) === "moov") {
        if (size > MAX_HEADER || at + size > total) return null;
        const header = Buffer.alloc(size - start);
        readSync(fd, header, 0, header.length, at + start);
        return sizeIn(header);
      }
      at += size;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (fd != null) closeSync(fd);
  }
}
