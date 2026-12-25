/**
 * Reads the export Facebook makes (Accounts Center, Export your
 * information), in its JSON form. A big account comes as several zips, read
 * together here:
 *
 *   your_facebook_activity/posts/your_posts__check_ins__photos_and_videos_1.json
 *   your_facebook_activity/posts/media/…    the pictures and clips themselves
 *
 * Facebook doesn't describe the format, and older exports have other folders
 * (posts/your_posts_1.json, photos_and_videos/…). The file doesn't say who
 * could see a post, and most were for friends, so everything goes to her
 * archive (lib/archive.ts), where only she sees it until she publishes it.
 *
 * Links and posts of others she passed on without a word of her own are only
 * counted, and so is what she wrote on others' timelines. Messages, comments,
 * groups and friends are never opened.
 */
import type { Archive } from "@/lib/importing/archive";
import { mended, together } from "@/lib/importing/instagram";
import { FACEBOOK_PAGES, FACEBOOK_POSTS, facebookPath } from "@/lib/importing/slim";

const JSON_MAX = 200 * 1024 * 1024;

export type FacebookPost = {
  /** when it was posted: the export has no number for a post */
  key: string;
  date: string;
  body: string;
  /** names of its files; null when a file isn't in the export */
  media: (string | null)[];
  bytes: number;
  archived: true;
};

export type FacebookFile = {
  archive: Archive;
  posts: FacebookPost[];
  left: { /** without words of her own */ shares: number; /** on someone else's timeline */ elsewhere: number; /** none of its files are there */ missing: number };
};

export class NotFacebook extends Error {}
/** the version made to look at in a browser, which is what Facebook offers first */
export class FacebookPages extends Error {}

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(object) : []);
/** people she named are written as @[100001:2048:Maja Berg] */
const words = (v: unknown) => mended(v).replace(/@\[\d+:\d+:([^\]]+)\]/g, "$1");

export async function readFacebook(files: string[]): Promise<FacebookFile> {
  let archive: Archive;
  try {
    archive = await together(files);
  } catch (error) {
    throw new NotFacebook(String(error));
  }
  const names = archive.files.map((f) => f.name);
  const from = names.filter((name) => FACEBOOK_POSTS.test(name));
  if (from.length === 0) {
    if (names.some((name) => FACEBOOK_PAGES.test(name))) throw new FacebookPages();
    throw new NotFacebook("no posts");
  }
  const entries: Json[] = [];
  for (const name of from) {
    try {
      const data: unknown = JSON.parse((await archive.read(name, JSON_MAX)).toString("utf8"));
      entries.push(...list(Array.isArray(data) ? data : Object.values(object(data)).find(Array.isArray)));
    } catch (error) {
      throw new NotFacebook(`${name}: ${String(error)}`);
    }
  }

  const at = new Map<string, { name: string; size: number }>();
  for (const f of archive.files) {
    const where = facebookPath(f.name);
    if (where) at.set(where, f);
  }

  const left = { shares: 0, elsewhere: 0, missing: 0 };
  const posts = new Map<string, FacebookPost>();
  const seen = new Set<string>();
  for (const entry of entries) {
    const time = typeof entry.timestamp === "number" && entry.timestamp > 0 ? entry.timestamp : null;
    if (!time) continue;
    // Facebook says what it was only in a sentence, in her language: this one can be told in English
    if (/ (wrote|posted) on .+ timeline\b/.test(mended(entry.title))) {
      left.elsewhere++;
      continue;
    }
    const parts = list(entry.attachments).flatMap((a) => list(a.data));
    const media = parts.map((p) => object(p.media)).filter((m) => typeof m.uri === "string");
    const link = parts.map((p) => mended(object(p.external_context).url)).find((url) => /^https?:\/\//.test(url));
    const own = list(entry.data).map((d) => words(d.post)).filter(Boolean).join("\n\n");
    if (!own && !media.length) {
      if (parts.length) left.shares++;
      continue;
    }
    const same = JSON.stringify([time, own, media.map((m) => m.uri)]);
    if (seen.has(same)) continue;
    seen.add(same);
    const found = media.map((m) => at.get(facebookPath(String(m.uri)) ?? "") ?? null);
    if (!own && found.every((f) => !f)) {
      left.missing++;
      continue;
    }
    // words under a picture are often the post's own, once more
    const body = [own];
    for (const under of [...media.map((m) => words(m.description)), link ?? ""]) if (under && !body.some((b) => b.includes(under))) body.push(under);
    let key = String(time);
    for (let n = 2; posts.has(key); n++) key = `${time}-${n}`;
    posts.set(key, {
      key,
      date: new Date(time * 1000).toISOString(),
      body: body.filter(Boolean).join("\n\n"),
      media: found.map((f) => f?.name ?? null),
      bytes: found.reduce((n, f) => n + (f?.size ?? 0), 0),
      archived: true,
    });
  }
  return { archive, posts: [...posts.values()].sort((a, b) => a.date.localeCompare(b.date)), left };
}
