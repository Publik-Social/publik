/**
 * Reads the export Instagram makes (Accounts Center, Export your
 * information), in its JSON form. A big account comes as several zips, read
 * together here:
 *
 *   …/media/posts_1.json, posts_2.json     posts, with the words and the time
 *   …/media/reels.json                     reels
 *   media/posts/202405/….jpg               the pictures and clips themselves
 *
 * Instagram doesn't describe the format; this follows what others who read
 * it have found. Messages, comments, likes and the rest are never opened.
 * Stories are only counted, and so are archived posts unless she asks for
 * them: she had them out of sight.
 */
import { openArchive, type Archive } from "@/lib/importing/archive";
import { INSTAGRAM_ACCOUNT, INSTAGRAM_ARCHIVED, INSTAGRAM_PAGES, INSTAGRAM_POSTS, INSTAGRAM_REELS, INSTAGRAM_STORIES, instagramClosed, isMacExtra, mediaPath } from "@/lib/importing/slim";

const JSON_MAX = 200 * 1024 * 1024;

export type InstagramPost = {
  /** when it was posted: the export has no number for a post */
  key: string;
  date: string;
  body: string;
  /** names of its files; null when a file isn't in the export */
  media: (string | null)[];
  bytes: number;
  /** she had it out of sight: here it is hers alone */
  archived: boolean;
};

export type InstagramFile = {
  archive: Archive;
  posts: InstagramPost[];
  left: { stories: number; archived: number; /** none of its files are there */ missing: number };
  /** whether the account was private; null when the export doesn't say */
  closed: boolean | null;
};

export class NotInstagram extends Error {}
/** the version made to look at in a browser, which is what Instagram offers first */
export class InstagramPages extends Error {}

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(object) : []);
const seconds = (v: unknown): number | null => (typeof v === "number" && v > 0 ? v : null);

/** Instagram writes every byte of "å" as a letter of its own. */
export function mended(value: unknown): string {
  if (typeof value !== "string") return "";
  if (/[^\u0000-\u00ff]/.test(value)) return value.trim();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(value, "latin1")).trim();
  } catch {
    return value.trim();
  }
}

/** Several zips as if they were one. The same name can be in more than one. */
export async function together(files: string[]): Promise<Archive> {
  const parts = await Promise.all(files.map((f) => openArchive(f)));
  return {
    files: parts.flatMap((p, i) => p.files.filter((f) => !isMacExtra(f.name)).map((f) => ({ ...f, name: `${i}/${f.name}` }))),
    read: (name, max) => {
      const cut = name.indexOf("/");
      return parts[Number(name.slice(0, cut))].read(name.slice(cut + 1), max);
    },
  };
}

export async function readInstagram(files: string[], withArchived = false): Promise<InstagramFile> {
  let archive: Archive;
  try {
    archive = await together(files);
  } catch (error) {
    throw new NotInstagram(String(error));
  }
  const named = (pattern: RegExp) => archive.files.filter((f) => pattern.test(f.name)).map((f) => f.name);
  const json = async (name: string): Promise<unknown> => {
    try {
      return JSON.parse((await archive.read(name, JSON_MAX)).toString("utf8"));
    } catch (error) {
      throw new NotInstagram(`${name}: ${String(error)}`);
    }
  };
  /** the list in a file, by itself or under a name such as ig_reels_media */
  const entries = async (names: string[]): Promise<Json[]> => {
    const all: Json[] = [];
    for (const name of names) {
      const data = await json(name);
      const found = Array.isArray(data) ? data : Object.values(object(data)).find(Array.isArray);
      all.push(...list(found));
    }
    return all;
  };

  const from = [...named(INSTAGRAM_POSTS), ...named(INSTAGRAM_REELS)];
  if (from.length === 0) {
    if (named(INSTAGRAM_PAGES).length) throw new InstagramPages();
    throw new NotInstagram("no posts");
  }

  const sizes = new Map<string, { name: string; size: number }>();
  for (const f of archive.files) {
    const at = mediaPath(f.name);
    if (at) sizes.set(at, f);
  }
  const fileOf = (uri: unknown) => {
    const at = /media\/.+$/.exec(typeof uri === "string" ? uri : "")?.[0];
    return (at && (sizes.get(at) ?? sizes.get(`${at}.mp4`))) || null;
  };

  const left = { stories: 0, archived: 0, missing: 0 };
  const posts = new Map<string, InstagramPost>();
  const seen = new Set<string>();
  const archived = await entries(named(INSTAGRAM_ARCHIVED));
  // in both lists: archived counts, so nothing she hid comes out in the open
  const hidden = new Set(archived.map((entry) => String(list(entry.media)[0]?.uri ?? "")).filter(Boolean));
  const shown = (await entries(from)).filter((entry) => !hidden.has(String(list(entry.media)[0]?.uri ?? "")));
  // her other posts come first, so their keys are the same with and without these
  for (const [entry, isArchived] of [...shown.map((e) => [e, false] as const), ...(withArchived ? archived.map((e) => [e, true] as const) : [])]) {
    const media = list(entry.media);
    // one picture: the words and the time are with the picture; several: with the post
    const time = seconds(entry.creation_timestamp) ?? seconds(media[0]?.creation_timestamp);
    if (!time || media.length === 0) continue;
    // a reel can be among the posts as well
    const uri = String(media[0].uri ?? "");
    if (seen.has(uri)) continue;
    seen.add(uri);
    const found = media.map((m) => fileOf(m.uri));
    if (found.every((f) => !f)) {
      left.missing++;
      continue;
    }
    let key = String(time);
    for (let n = 2; posts.has(key); n++) key = `${time}-${n}`;
    posts.set(key, {
      key,
      date: new Date(time * 1000).toISOString(),
      body: mended(entry.title) || mended(media[0].title),
      media: found.map((f) => f?.name ?? null),
      bytes: found.reduce((n, f) => n + (f?.size ?? 0), 0),
      archived: isArchived,
    });
  }
  const count = async (pattern: RegExp) => (await entries(named(pattern)).catch(() => [])).length;
  left.stories = await count(INSTAGRAM_STORIES);
  left.archived = withArchived ? 0 : archived.length;

  let closed: boolean | null = null;
  const about = named(INSTAGRAM_ACCOUNT)[0];
  if (about) {
    const said = instagramClosed((await archive.read(about, JSON_MAX).catch(() => "")).toString("utf8"));
    if (said) closed = said.toLowerCase() !== "false";
  }
  return { archive, posts: [...posts.values()].sort((a, b) => a.date.localeCompare(b.date)), left, closed };
}

/** The newest posts whose pictures fit in `room` bytes; everything when there is room. Archived ones get what the others leave. */
export function thatFit<T extends { bytes: number; date: string; archived?: boolean }>(posts: T[], room: number): T[] {
  const open = newest(posts.filter((p) => !p.archived), room);
  const left = open.length < posts.filter((p) => !p.archived).length ? 0 : room - open.reduce((n, p) => n + p.bytes, 0);
  return [...newest(posts.filter((p) => p.archived), left), ...open];
}

function newest<T extends { bytes: number; date: string }>(posts: T[], room: number): T[] {
  const kept: T[] = [];
  for (const p of [...posts].sort((a, b) => b.date.localeCompare(a.date))) {
    room -= p.bytes;
    if (room < 0) break; // no older ones either, so there are no gaps
    kept.push(p);
  }
  return kept.reverse();
}
