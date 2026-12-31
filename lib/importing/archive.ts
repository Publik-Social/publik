/**
 * The file another service hands out: a .zip, or the .tar.gz older Mastodon
 * servers make. Files inside are read one at a time, each with a size limit.
 */
import { createReadStream, createWriteStream } from "node:fs";
import { open, rm } from "node:fs/promises";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { listTar } from "@/lib/tar";
import { listZip, readZipEntry } from "@/lib/zip";

export type Archive = {
  files: { name: string; size: number }[];
  /** throws when it is larger than `max` bytes */
  read: (name: string, max: number) => Promise<Buffer>;
};

async function startOf(file: string, length: number): Promise<Buffer> {
  const handle = await open(file, "r");
  try {
    const { bytesRead, buffer } = await handle.read(Buffer.alloc(length), 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function isGzip(file: string): Promise<boolean> {
  const start = await startOf(file, 2);
  return start[0] === 0x1f && start[1] === 0x8b;
}

/** Unpacks a .gz to `to`, up to `max` bytes. Leaves nothing behind when it fails. */
export async function gunzipTo(file: string, to: string, max: number): Promise<void> {
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      done(size > max ? new Error("gzip: too large") : null, chunk);
    },
  });
  try {
    await pipeline(createReadStream(file), createGunzip(), limit, createWriteStream(to));
  } catch (error) {
    await rm(to, { force: true });
    throw error;
  }
}

/** Opens a .zip or an unpacked .tar. Throws when it is neither. */
export async function openArchive(file: string): Promise<Archive> {
  const zipped = (await startOf(file, 2)).toString("latin1") === "PK";
  if (zipped) {
    const entries = new Map((await listZip(file)).map((e) => [e.name, e]));
    return {
      files: [...entries.values()],
      read: (name, max) => {
        const entry = entries.get(name);
        if (!entry) throw new Error(`zip: no ${name}`);
        return readZipEntry(file, entry, max);
      },
    };
  }
  const entries = new Map((await listTar(file)).map((e) => [e.name, e]));
  return {
    files: [...entries.values()],
    read: async (name, max) => {
      const entry = entries.get(name);
      if (!entry || entry.size > max) throw new Error(`tar: no ${name}, or it is too large`);
      const handle = await open(file, "r");
      try {
        const data = Buffer.alloc(entry.size);
        const { bytesRead } = await handle.read(data, 0, entry.size, entry.offset);
        if (bytesRead !== entry.size) throw new Error("tar: cut short");
        return data;
      } finally {
        await handle.close();
      }
    },
  };
}
