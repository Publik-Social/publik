/**
 * Just enough tar to write and read Publik downloads (lib/export.ts,
 * lib/import.ts), without a dependency. Plain ustar: regular files only,
 * names up to 255 bytes. macOS and Windows open .tar files with a double
 * click, and photos and videos are already compressed, so no gzip.
 */
import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";

const BLOCK = 512;

export type TarSource = { name: string; mtime?: Date } & ({ data: Buffer } | { file: string; size: number });

function octal(value: number, width: number): string {
  return value.toString(8).padStart(width - 1, "0") + "\0";
}

function header(name: string, size: number, mtime: Date): Buffer {
  const h = Buffer.alloc(BLOCK);
  let base = name;
  let prefix = "";
  if (Buffer.byteLength(name) > 100) {
    // split on a slash so that prefix/name rebuilds the path
    const cut = name.lastIndexOf("/", 155);
    if (cut <= 0 || Buffer.byteLength(name.slice(cut + 1)) > 100) throw new Error(`tar: name too long: ${name}`);
    prefix = name.slice(0, cut);
    base = name.slice(cut + 1);
  }
  h.write(base, 0, 100, "utf8");
  h.write(octal(0o644, 8), 100, "ascii");
  h.write(octal(0, 8), 108, "ascii");
  h.write(octal(0, 8), 116, "ascii");
  h.write(octal(size, 12), 124, "ascii");
  h.write(octal(Math.floor(mtime.getTime() / 1000), 12), 136, "ascii");
  h.write("        ", 148, "ascii"); // checksum counts as spaces while summing
  h.write("0", 156, "ascii");
  h.write("ustar\0", 257, "ascii");
  h.write("00", 263, "ascii");
  h.write(prefix, 345, 155, "utf8");
  let sum = 0;
  for (const byte of h) sum += byte;
  h.write(octal(sum, 7) + " ", 148, "ascii");
  return h;
}

const padding = (size: number) => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

/** Yields the archive chunk by chunk, so a big download never sits in memory. */
export async function* tarStream(sources: AsyncIterable<TarSource> | Iterable<TarSource>): AsyncGenerator<Buffer> {
  for await (const source of sources) {
    const mtime = source.mtime ?? new Date();
    if ("data" in source) {
      yield header(source.name, source.data.length, mtime);
      yield source.data;
      yield padding(source.data.length);
    } else {
      yield header(source.name, source.size, mtime);
      let sent = 0;
      for await (const chunk of createReadStream(source.file, { end: source.size - 1 })) {
        sent += (chunk as Buffer).length;
        yield chunk as Buffer;
      }
      if (sent !== source.size) throw new Error(`tar: ${source.file} changed size while being read`);
      yield padding(source.size);
    }
  }
  yield Buffer.alloc(BLOCK * 2);
}

export type TarEntry = { name: string; size: number; offset: number };

/** Lists the regular files in a tar file on disk, with where each one's bytes start. */
export async function listTar(file: string): Promise<TarEntry[]> {
  const handle = await open(file, "r");
  try {
    const { size: total } = await handle.stat();
    const entries: TarEntry[] = [];
    const h = Buffer.alloc(BLOCK);
    let pos = 0;
    while (pos + BLOCK <= total) {
      await handle.read(h, 0, BLOCK, pos);
      if (h.every((b) => b === 0)) break;
      const text = (start: number, length: number) => h.subarray(start, start + length).toString("utf8").split("\0")[0];
      const size = parseInt(text(124, 12).trim() || "0", 8);
      if (!Number.isFinite(size) || size < 0) throw new Error("tar: not a tar file");
      const type = text(156, 1);
      const prefix = text(257, 6).startsWith("ustar") ? text(345, 155) : "";
      const name = prefix ? `${prefix}/${text(0, 100)}` : text(0, 100);
      if (type === "0" || type === "") entries.push({ name, size, offset: pos + BLOCK });
      pos += BLOCK + size + ((BLOCK - (size % BLOCK)) % BLOCK);
    }
    return entries;
  } finally {
    await handle.close();
  }
}
