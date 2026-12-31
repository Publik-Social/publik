/**
 * Runs in the browser, before an upload: makes a much smaller .zip out of an
 * export, with only what the import reads. Instagram's holds stories, messages
 * and searches beside the posts, as X's and Facebook's do, and Ghost's holds
 * themes and several sizes of each picture. None of that has to leave her computer, or fit on the
 * server. Files are copied as they are packed, by pointing at pieces of the
 * original, so nothing large is held in memory.
 */
import { readAccount, readList, readPosts, X_ACCOUNT, X_CLOSED, X_LONG, X_POSTS } from "@/lib/importing/x-format";

const END = 0x06054b50;
const END64 = 0x06064b50;
const FILE = 0x02014b50;
const LOCAL = 0x04034b50;
const TEXT_MAX = 300 * 1024 * 1024;
const LIST_MAX = 64 * 1024 * 1024;
/** what a .zip can hold without its larger format; past this there is a second one */
const PART_MAX = 3.9 * 1024 ** 3;
const PART_FILES = 60_000;

type Entry = { from: Blob; name: string; size: number; packed: number; method: number; crc: number; offset: number; /** written here instead */ data?: Blob };

// in the folder "media" ("content" before 2023): files elsewhere have the same names, such as the statistics on her reels
export const INSTAGRAM_POSTS = /\/(media|content)\/posts_\d+\.json$/;
export const INSTAGRAM_REELS = /\/(media|content)\/(reels|igtv_videos)\.json$/;
/** the version made for looking at */
export const INSTAGRAM_PAGES = /\/(posts_\d+|reels|start_here|index)\.html$/;
/** only how many there are is told */
export const INSTAGRAM_STORIES = /\/(media|content)\/stories\.json$/;
export const INSTAGRAM_ARCHIVED = /\/(media|content)\/archived_posts\.json$/;
/** not the one in the folder "threads": that account can be open while this one is closed */
export const INSTAGRAM_ACCOUNT = /\/personal_information\/personal_information\.json$/;
/** whether the account is closed to others */
export const instagramClosed = (account: string) => /"Private Account":\s*\{[^}]*?"value":\s*"(\w+)"/.exec(account)?.[1] ?? null;

/** "0/instagram-lea/media/posts/202405/x.jpg" -> media/posts/202405/x.jpg, whatever folder the zip has around it */
export function mediaPath(name: string): string | null {
  const at = /\/((?:[^/]+\/)?media\/.+)$/.exec(name);
  return at && at[1].slice(at[1].indexOf("media/"));
}

// other people's posts, albums and check-ins have lists of their own, which stay out
export const FACEBOOK_POSTS = /\/posts\/your_posts(__check_ins__photos_and_videos)?(_\d+)?\.json$/;
/** the version made for looking at */
export const FACEBOOK_PAGES = /\/(your_posts\w*|start_here|index)\.html$/;
/** "0/facebook-maja/your_facebook_activity/posts/media/x.jpg" -> posts/media/x.jpg, as the list names it too */
export const facebookPath = (name: string): string | null => /(?:^|\/)((?:posts|photos_and_videos)\/.+)$/.exec(name.replace(/^.*?your_facebook_activity\//, ""))?.[1] ?? null;

/** A Mac adds these beside each file when it packs a folder. */
export const isMacExtra = (name: string) => /(^|\/)__MACOSX\//.test(name) || /(^|\/)\._/.test(name);

const viewOf = async (blob: Blob, start: number, end: number) => new DataView(await blob.slice(start, end).arrayBuffer());

async function listEntries(from: Blob): Promise<Entry[]> {
  const tail = await viewOf(from, Math.max(0, from.size - 65557), from.size);
  let at = tail.byteLength - 22;
  while (at >= 0 && tail.getUint32(at, true) !== END) at--;
  if (at < 0) throw new Error("zip: not a zip file");
  let count = tail.getUint16(at + 10, true);
  let size = tail.getUint32(at + 12, true);
  let start = tail.getUint32(at + 16, true);
  if (at >= 20 && (count === 0xffff || size === 0xffffffff || start === 0xffffffff)) {
    const where = Number(tail.getBigUint64(at - 20 + 8, true));
    const end = await viewOf(from, where, where + 56);
    if (end.getUint32(0, true) !== END64) throw new Error("zip: damaged");
    count = Number(end.getBigUint64(32, true));
    size = Number(end.getBigUint64(40, true));
    start = Number(end.getBigUint64(48, true));
  }
  if (size > LIST_MAX) throw new Error("zip: too many files");
  const list = await viewOf(from, start, start + size);
  const decoder = new TextDecoder();
  const entries: Entry[] = [];
  let pos = 0;
  for (let i = 0; i < count; i++) {
    if (list.getUint32(pos, true) !== FILE) throw new Error("zip: damaged");
    const nameLength = list.getUint16(pos + 28, true);
    const extraLength = list.getUint16(pos + 30, true);
    const entry: Entry = {
      from,
      name: decoder.decode(new Uint8Array(list.buffer, pos + 46, nameLength)),
      method: list.getUint16(pos + 10, true),
      crc: list.getUint32(pos + 16, true),
      packed: list.getUint32(pos + 20, true),
      size: list.getUint32(pos + 24, true),
      offset: list.getUint32(pos + 42, true),
    };
    let extra = pos + 46 + nameLength;
    const extraEnd = extra + extraLength;
    while (extra + 4 <= extraEnd) {
      const length = list.getUint16(extra + 2, true);
      if (list.getUint16(extra, true) === 1) {
        let field = extra + 4;
        for (const key of ["size", "packed", "offset"] as const) {
          if (entry[key] !== 0xffffffff) continue;
          entry[key] = Number(list.getBigUint64(field, true));
          field += 8;
        }
      }
      extra += 4 + length;
    }
    if (list.getUint16(pos + 8, true) & 1) throw new Error("zip: locked");
    if (!entry.name.endsWith("/") && !isMacExtra(entry.name)) entries.push(entry);
    pos += 46 + nameLength + extraLength + list.getUint16(pos + 32, true);
  }
  return entries;
}

async function packedData(entry: Entry): Promise<Blob> {
  if (entry.data) return entry.data;
  const head = await viewOf(entry.from, entry.offset, entry.offset + 30);
  if (head.getUint32(0, true) !== LOCAL) throw new Error("zip: damaged");
  const start = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  if (start + entry.packed > entry.from.size) throw new Error("zip: cut short");
  return entry.from.slice(start, start + entry.packed);
}

async function readText(entry: Entry): Promise<string> {
  if (entry.size > TEXT_MAX) throw new Error("zip: too large to read");
  const data = await packedData(entry);
  if (entry.method === 0) return data.text();
  if (entry.method !== 8) throw new Error("zip: can't unpack");
  return new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
}

function crc32(data: Uint8Array): number {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

/** The same file with other words in it. */
function rewritten(entry: Entry, value: unknown): Entry {
  const data = new TextEncoder().encode(JSON.stringify(value));
  return { ...entry, method: 0, size: data.length, packed: data.length, crc: crc32(data), data: new Blob([data]) };
}

/** The fields both kinds of header have, from the version on. */
function fields(entry: Entry, nameLength: number): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(26));
  view.setUint16(0, 20, true); // version
  view.setUint16(2, 0x800, true); // the name is in UTF-8
  view.setUint16(4, entry.method, true);
  view.setUint16(8, 0x21, true); // 1 January 1980: nobody reads it
  view.setUint32(10, entry.crc, true);
  view.setUint32(14, entry.packed, true);
  view.setUint32(18, entry.size, true);
  view.setUint16(22, nameLength, true);
  return new Uint8Array(view.buffer);
}

const numbers = (...list: [value: number, bytes: 2 | 4][]): Uint8Array<ArrayBuffer> => {
  const view = new DataView(new ArrayBuffer(list.reduce((n, [, bytes]) => n + bytes, 0)));
  let at = 0;
  for (const [value, bytes] of list) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += bytes;
  }
  return new Uint8Array(view.buffer);
};

async function pack(entries: Entry[]): Promise<File> {
  const data: Blob[] = [];
  for (let i = 0; i < entries.length; i += 50) data.push(...(await Promise.all(entries.slice(i, i + 50).map(packedData))));
  const encoder = new TextEncoder();
  const body: BlobPart[] = [];
  const list: BlobPart[] = [];
  let at = 0;
  let listSize = 0;
  for (const [i, entry] of entries.entries()) {
    const name = encoder.encode(entry.name);
    const both = fields(entry, name.length);
    body.push(numbers([LOCAL, 4]), both, name, data[i]);
    list.push(numbers([FILE, 4], [20, 2]), both, numbers([0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name);
    at += 30 + name.length + entry.packed;
    listSize += 46 + name.length;
  }
  const end = numbers([END, 4], [0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [listSize, 4], [at, 4], [0, 2]);
  return new File([...body, ...list, end], "export.zip", { type: "application/zip" });
}

function uris(value: unknown, found: Set<string>): void {
  if (Array.isArray(value)) for (const v of value) uris(v, found);
  else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (key === "uri" && typeof v === "string") found.add(/media\/.+$/.exec(v)?.[0] ?? v);
      else uris(v, found);
    }
  }
}

async function neededFromInstagram(entries: Entry[], withArchived: boolean): Promise<Entry[]> {
  const posts = entries.filter((e) => [INSTAGRAM_POSTS, INSTAGRAM_REELS, ...(withArchived ? [INSTAGRAM_ARCHIVED] : [])].some((list) => list.test(`/${e.name}`)));
  const wanted = new Set<string>();
  for (const e of posts) uris(JSON.parse(await readText(e)), wanted);
  const needed = entries.filter((e) => {
    if (posts.includes(e)) return true;
    const at = mediaPath(`/${e.name}`);
    return at != null && (wanted.has(at) || wanted.has(at.replace(/\.mp4$/, "")));
  });
  // her stories, email address and birthday stay out of it: a count and one yes or no are all that's told
  for (const e of entries) {
    if (needed.includes(e)) continue;
    if (INSTAGRAM_STORIES.test(`/${e.name}`) || INSTAGRAM_ARCHIVED.test(`/${e.name}`)) {
      const data: unknown = JSON.parse(await readText(e));
      const found = Array.isArray(data) ? data : Object.values(data ?? {}).find(Array.isArray);
      // one that is among the posts as well is named, so it isn't taken for a public one
      needed.push(rewritten(e, (found ?? []).map((item) => {
        const own = new Set<string>();
        uris((item as { media?: unknown[] } | null)?.media?.[0], own);
        return INSTAGRAM_ARCHIVED.test(`/${e.name}`) && [...own].some((uri) => wanted.has(uri)) ? { media: [{ uri: [...own][0] }] } : {};
      })));
    } else if (INSTAGRAM_ACCOUNT.test(`/${e.name}`)) {
      const closed = instagramClosed(await readText(e));
      if (closed) needed.push(rewritten(e, { "Private Account": { value: closed } }));
    }
  }
  return needed;
}

async function neededFromGhost(entries: Entry[]): Promise<Entry[]> {
  const data = entries.filter((e) => /\.json$/.test(e.name) && !/(^|\/)(themes|content)\//.test(e.name));
  const words = (await Promise.all(data.map(readText))).join("\n");
  // inside the JSON a picture's address can end with a quote, a \ or a space
  const wanted = new Set<string>();
  for (const [at] of words.matchAll(/\/content\/images\/[^"'\\\s?#&<>)]+/g)) {
    for (const name of [at, at.replace(/\/size\/w\d+(?:h\d+)?(?:\/format\/\w+)?\//, "/")]) {
      wanted.add(name.normalize("NFC"));
      try {
        wanted.add(decodeURIComponent(name).normalize("NFC"));
      } catch {
        // a % that stands for itself
      }
    }
  }
  return entries.filter((e) => {
    if (data.includes(e)) return true;
    const at = /\/content\/images\/.+$/.exec(`/${e.name}`)?.[0];
    return at != null && wanted.has(at.normalize("NFC"));
  });
}

async function neededFromFacebook(entries: Entry[]): Promise<Entry[]> {
  const posts = entries.filter((e) => FACEBOOK_POSTS.test(e.name));
  const wanted = new Set<string>();
  const look = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(look);
    else if (value && typeof value === "object") {
      for (const [key, v] of Object.entries(value)) {
        if (key === "uri" && typeof v === "string") wanted.add(facebookPath(v) ?? v);
        else look(v);
      }
    }
  };
  for (const e of posts) look(JSON.parse(await readText(e)));
  return entries.filter((e) => posts.includes(e) || wanted.has(facebookPath(e.name) ?? ""));
}

async function neededFromX(entries: Entry[]): Promise<Entry[]> {
  const those = (pattern: RegExp) => entries.filter((e) => pattern.test(e.name));
  const lists = async (from: Entry[]) => (await Promise.all(from.map(async (e) => readList(await readText(e))))).flat();
  const [posts, long, [about]] = [those(X_POSTS), those(X_LONG), those(X_ACCOUNT)];
  const account = about ? readAccount(await readText(about)) : null;
  const wanted = new Set(readPosts(await lists(posts), await lists(long), account, entries.map((e) => e.name)).posts.flatMap((p) => p.media.map((m) => m.name)));
  const needed = entries.filter((e) => posts.includes(e) || long.includes(e) || wanted.has(e.name));
  // her email address stays out of it, and so do the words she wrote for a few
  if (account) needed.push(rewritten(about, [{ account: { accountId: account.id, username: account.name } }]));
  for (const e of those(X_CLOSED)) needed.push(rewritten(e, (await lists([e])).map(() => ({}))));
  return needed;
}

/** the services whose exports are made smaller first */
export type SlimSource = "instagram" | "facebook" | "ghost" | "x";
export const isSlim = (from: string): from is SlimSource => ["instagram", "facebook", "ghost", "x"].includes(from);

/**
 * The same export with only what's needed, as one file, or several when that
 * is still more than a plain .zip can hold. Null when it can't be made smaller
 * here: then the files are sent as they are, and the server has its say.
 */
export async function slim(from: SlimSource, files: File[], withArchived = false): Promise<File[] | "instagram-pages" | "not-instagram" | "facebook-pages" | "not-facebook" | "not-x" | null> {
  try {
    const all: Entry[] = [];
    // each file's names get a folder of their own, so two files never overwrite each other
    for (const [i, file] of files.entries()) all.push(...(await listEntries(file)).map((e) => ({ ...e, name: `${i}/${e.name}` })));
    if (from === "instagram" && !all.some((e) => INSTAGRAM_POSTS.test(e.name) || INSTAGRAM_REELS.test(e.name))) {
      return all.some((e) => INSTAGRAM_PAGES.test(e.name)) ? "instagram-pages" : "not-instagram";
    }
    if (from === "facebook" && !all.some((e) => FACEBOOK_POSTS.test(e.name))) {
      return all.some((e) => FACEBOOK_PAGES.test(e.name)) ? "facebook-pages" : "not-facebook";
    }
    if (from === "x" && !all.some((e) => X_POSTS.test(e.name))) return "not-x";
    const needed = await { instagram: () => neededFromInstagram(all, withArchived), ghost: () => neededFromGhost(all), facebook: () => neededFromFacebook(all), x: () => neededFromX(all) }[from]();
    if (needed.length === 0) return null;
    const parts: Entry[][] = [[]];
    let size = 0;
    for (const e of needed) {
      if (size + e.packed > PART_MAX || parts.at(-1)!.length >= PART_FILES) {
        if (from === "ghost" || from === "x") return null; // the server takes one file of these
        parts.push([]);
        size = 0;
      }
      parts.at(-1)!.push(e);
      size += e.packed;
    }
    return await Promise.all(parts.map(pack));
  } catch (error) {
    console.warn("[import] sending the whole file:", error);
    return null;
  }
}
