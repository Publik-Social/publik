/**
 * Just enough zip to read a download from another service (lib/importing),
 * without a dependency. Files are read from disk one at a time, so a large
 * download never sits in memory, and each has a size limit, so a small file
 * can't unpack into something that fills the server.
 */
import { open, type FileHandle } from "node:fs/promises";
import { promisify } from "node:util";
import { inflateRaw } from "node:zlib";

const inflate = promisify(inflateRaw) as (data: Buffer, options: { maxOutputLength: number }) => Promise<Buffer>;

export type ZipEntry = { name: string; size: number; packed: number; method: number; offset: number };

const END = 0x06054b50;
const END64 = 0x06064b50;
const FILE = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_LIST = 64 * 1024 * 1024; // the list of files itself

async function bytes(handle: FileHandle, at: number, length: number): Promise<Buffer> {
  const out = Buffer.alloc(length);
  const { bytesRead } = await handle.read(out, 0, length, at);
  if (bytesRead !== length) throw new Error("zip: cut short");
  return out;
}

/** Lists the files (not folders) in a zip on disk. Throws when it isn't one. */
export async function listZip(file: string): Promise<ZipEntry[]> {
  const handle = await open(file, "r");
  try {
    const { size: total } = await handle.stat();
    const tail = await bytes(handle, Math.max(0, total - 65557), Math.min(total, 65557));
    let at = tail.length - 22;
    while (at >= 0 && tail.readUInt32LE(at) !== END) at--;
    if (at < 0) throw new Error("zip: not a zip file");
    let count = tail.readUInt16LE(at + 10);
    let size = tail.readUInt32LE(at + 12);
    let start = tail.readUInt32LE(at + 16);
    if (at >= 20 && (count === 0xffff || size === 0xffffffff || start === 0xffffffff)) {
      // zip64: past 65,535 files or 4 GB, the real numbers are in another record
      const end = await bytes(handle, Number(tail.readBigUInt64LE(at - 20 + 8)), 56);
      if (end.readUInt32LE(0) !== END64) throw new Error("zip: damaged");
      count = Number(end.readBigUInt64LE(32));
      size = Number(end.readBigUInt64LE(40));
      start = Number(end.readBigUInt64LE(48));
    }
    if (size > MAX_LIST) throw new Error("zip: too many files");
    const list = await bytes(handle, start, size);
    const entries: ZipEntry[] = [];
    let pos = 0;
    for (let i = 0; i < count; i++) {
      if (list.readUInt32LE(pos) !== FILE) throw new Error("zip: damaged");
      const nameLength = list.readUInt16LE(pos + 28);
      const extraLength = list.readUInt16LE(pos + 30);
      const entry = {
        name: list.toString("utf8", pos + 46, pos + 46 + nameLength),
        method: list.readUInt16LE(pos + 10),
        packed: list.readUInt32LE(pos + 20),
        size: list.readUInt32LE(pos + 24),
        offset: list.readUInt32LE(pos + 42),
      };
      const locked = (list.readUInt16LE(pos + 8) & 1) === 1;
      // zip64: only the numbers that didn't fit are here, in this order
      let extra = pos + 46 + nameLength;
      const extraEnd = extra + extraLength;
      while (extra + 4 <= extraEnd) {
        const id = list.readUInt16LE(extra);
        const length = list.readUInt16LE(extra + 2);
        if (id === 1) {
          let field = extra + 4;
          for (const key of ["size", "packed", "offset"] as const) {
            if (entry[key] !== 0xffffffff) continue;
            entry[key] = Number(list.readBigUInt64LE(field));
            field += 8;
          }
        }
        extra += 4 + length;
      }
      if (!entry.name.endsWith("/") && !locked) entries.push(entry);
      pos += 46 + nameLength + extraLength + list.readUInt16LE(pos + 32);
    }
    return entries;
  } finally {
    await handle.close();
  }
}

/** One file out of the zip. Throws when it is larger than `max` bytes. */
export async function readZipEntry(file: string, entry: ZipEntry, max: number): Promise<Buffer> {
  if (entry.size > max || entry.packed > max) throw new Error(`zip: ${entry.name} is too large`);
  const handle = await open(file, "r");
  try {
    const head = await bytes(handle, entry.offset, 30);
    if (head.readUInt32LE(0) !== LOCAL) throw new Error("zip: damaged");
    const data = await bytes(handle, entry.offset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28), entry.packed);
    if (entry.method === 0) return data;
    if (entry.method !== 8) throw new Error(`zip: can't unpack ${entry.name}`);
    return await inflate(data, { maxOutputLength: Math.max(1, max) });
  } finally {
    await handle.close();
  }
}
