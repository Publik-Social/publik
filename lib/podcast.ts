/**
 * Her podcast: one show per Publik. The show is a handful of settings; an
 * episode is a post of kind "episode" (lib/posts) with a row in `episodes`.
 * Podcast apps read /podcast/feed.xml.
 */
import { createHash, randomUUID } from "node:crypto";
import { statSync } from "node:fs";
import { db } from "@/db/client";
import { repliesTo } from "@/lib/article-page";
import { isPublicObject } from "@/lib/addressing";
import { config } from "@/lib/config";
import { defaultPostLanguage } from "@/lib/languages";
import { deleteMedia, findMedia } from "@/lib/media";
import { isCategory } from "@/lib/podcast-categories";
import { createPost, getPost, type Post } from "@/lib/posts";
import type { Visibility } from "@/lib/privacy";
import { getProfile } from "@/lib/profile";
import { getSetting, PODCAST_COVER_KEY, setSetting } from "@/lib/settings";
import { withoutLeadingMention } from "@/lib/text";
import { leadingTime } from "@/lib/time-code";

export const SHOW_NAME_MAX = 100;
export const SHOW_ABOUT_MAX = 2000;
export const QUOTE_MAX = 280;
export const EPISODE_TITLE_MAX = 150;
export const NOTES_MAX = 10_000;

export type Show = {
  title: string;
  about: string;
  /** an Apple Podcasts category, "Society & Culture > Documentary" */
  category: string;
  author: string;
  /** ISO 639-1 */
  language: string;
  explicit: boolean;
  coverId: string;
  /** the cover was set from the name, so it follows the name */
  coverMade: boolean;
  /** in the feed only while Spotify and Apple check that the show is hers */
  email: string | null;
};

export const origin = () => config.origin.replace(/\/$/, "");
export const feedUrl = () => `${origin()}/podcast/feed.xml`;

export function getShow(): Show | null {
  const title = getSetting("podcast_title")?.trim();
  const coverId = getSetting(PODCAST_COVER_KEY);
  if (!title || !coverId) return null;
  return {
    title,
    about: getSetting("podcast_about") ?? "",
    category: getSetting("podcast_category") ?? "",
    author: getSetting("podcast_author")?.trim() || getProfile().name,
    language: getSetting("podcast_language") || defaultPostLanguage() || "en",
    explicit: getSetting("podcast_explicit") === "1",
    coverId,
    coverMade: getSetting("podcast_cover_made") === "1",
    email: getSetting("podcast_email")?.trim() || null,
  };
}

/** Shown on her page. Off hides it there; the feed and the episodes' own pages go on. */
export const podcastOn = (): boolean => getShow() != null && getSetting("podcast_on") !== "0";
export const setPodcastOn = (on: boolean): void => setSetting("podcast_on", on ? "1" : "0");

export type ShowInput = Pick<Show, "title" | "about" | "category" | "coverId" | "coverMade"> & { author?: string; language?: string | null; explicit?: boolean };
export type ShowError = "name" | "about" | "category" | "cover";

export function saveShow(input: ShowInput): ShowError | null {
  const title = input.title.replace(/\s+/g, " ").trim().slice(0, SHOW_NAME_MAX);
  const about = input.about.trim().slice(0, SHOW_ABOUT_MAX);
  if (!title) return "name";
  // both are required by Apple and Spotify, so better asked here than refused there
  if (!about) return "about";
  if (!isCategory(input.category)) return "category";
  const before = getSetting(PODCAST_COVER_KEY);
  if (input.coverId !== before) {
    const row = db.prepare("SELECT mime, post_id FROM media WHERE id = ?").get(input.coverId) as { mime: string; post_id: string | null } | undefined;
    // podcast apps take JPEG and PNG only
    if (!row || row.post_id != null || !/^image\/(jpeg|png)$/.test(row.mime)) return "cover";
    setSetting(PODCAST_COVER_KEY, input.coverId);
    if (before) deleteMedia(before);
  }
  setSetting("podcast_cover_made", input.coverMade ? "1" : "0");
  setSetting("podcast_title", title);
  setSetting("podcast_about", about);
  setSetting("podcast_category", input.category);
  if (input.author !== undefined) setSetting("podcast_author", input.author.trim().slice(0, SHOW_NAME_MAX));
  if (input.language) setSetting("podcast_language", input.language);
  if (input.explicit !== undefined) setSetting("podcast_explicit", input.explicit ? "1" : "0");
  return null;
}

/** The address Spotify sends its code to. Anyone can read it in the feed, so she clears it once the show is listed. */
export function setShowEmail(raw: string): boolean {
  const email = raw.trim();
  if (email && !/^[^\s@<>&"]+@[^\s@<>&"]+\.[^\s@<>&"]+$/.test(email)) return false;
  setSetting("podcast_email", email);
  return true;
}

/**
 * The show's own id in the podcast:guid tag: a UUID v5 of the feed address,
 * as the namespace asks. Kept once made, so it survives a new address.
 */
export function showGuid(): string {
  const kept = getSetting("podcast_guid");
  if (kept) return kept;
  const namespace = Buffer.from("ead4c236bf5858c6a2c6a6b28d128cb6", "hex");
  const h = createHash("sha1").update(namespace).update(feedUrl().replace(/^https?:\/\//, "")).digest().subarray(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const guid = h.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  setSetting("podcast_guid", guid);
  return guid;
}

export function nextEpisodeNumber(): number {
  return Number((db.prepare("SELECT COALESCE(MAX(number), 0) + 1 AS n FROM episodes").get() as { n: number }).n);
}

export type EpisodeInput = {
  audioId: string;
  seconds: number;
  title: string;
  notes: string;
  lead: "text" | "picture";
  quote: string | null;
  quoteAt: number | null;
  /** her own picture; the show's cover stands in without one */
  picture: { id: string; alt: string } | null;
  visibility: Visibility;
  language: string | null;
};

/** Store an episode as published; delivering it is the caller's job. */
export function createEpisode(input: EpisodeInput): { id: string; number: number } | { error: string } {
  const title = input.title.replace(/\s+/g, " ").trim().slice(0, EPISODE_TITLE_MAX);
  if (!title) return { error: "The episode needs a title." };
  if (input.notes.length > NOTES_MAX) return { error: "The show notes are too long." };
  const audio = db.prepare("SELECT 1 FROM media WHERE id = ? AND media_type = 'audio' AND post_id IS NULL").get(input.audioId);
  const file = audio && findMedia(input.audioId);
  if (!file) return { error: "The audio file is gone. Pick it again." };
  const picture =
    input.lead === "picture" && input.picture && db.prepare("SELECT 1 FROM media WHERE id = ? AND media_type = 'image' AND post_id IS NULL").get(input.picture.id)
      ? input.picture
      : null;
  const quote = (input.lead === "text" && input.quote?.replace(/\s+/g, " ").trim().slice(0, QUOTE_MAX)) || null;
  const seconds = Number.isFinite(input.seconds) ? Math.max(0, Math.round(input.seconds)) : 0;
  const quoteAt = quote && input.quoteAt != null && input.quoteAt >= 0 && (!seconds || input.quoteAt < seconds) ? Math.floor(input.quoteAt) : null;
  const number = nextEpisodeNumber();
  db.exec("BEGIN IMMEDIATE");
  try {
    const id = createPost({
      kind: "episode",
      title,
      body: input.notes.trim(),
      media: [{ id: input.audioId }, ...(picture ? [{ id: picture.id, alt_text: picture.alt }] : [])],
      visibility: input.visibility,
      language: input.language,
    });
    db.prepare("INSERT INTO episodes (post_id, number, guid, seconds, bytes, lead, quote, quote_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
      id,
      number,
      randomUUID(),
      seconds,
      statSync(file.file).size,
      input.lead,
      quote,
      quoteAt,
    );
    db.exec("COMMIT");
    setSetting("podcast_lead", input.lead);
    // a new episode is a yes to having a podcast
    setPodcastOn(true);
    return { id, number };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function getEpisode(number: string): Post | null {
  if (!/^\d{1,6}$/.test(number)) return null;
  const row = db.prepare("SELECT post_id FROM episodes WHERE number = ?").get(Number(number)) as { post_id: string } | undefined;
  return row ? getPost(row.post_id) : null;
}

/** Newest first. Podcast apps and visitors get only the public ones. */
export function listEpisodes({ publicOnly }: { publicOnly: boolean }): Post[] {
  const rows = db
    .prepare(
      `SELECT id FROM posts WHERE kind = 'episode' AND published_at IS NOT NULL ${publicOnly ? "AND visibility = 'public'" : ""}
       ORDER BY published_at DESC`,
    )
    .all() as { id: string }[];
  return rows.map((r) => getPost(r.id)!);
}

export const audioOf = (post: Post) => post.media.find((m) => m.media_type === "audio") ?? null;
/** The picture she chose, or the show's cover. */
export function pictureOf(post: Post): { path: string; alt: string } | null {
  const own = post.media.find((m) => m.media_type === "image");
  if (own) return { path: own.path, alt: own.alt_text ?? "" };
  const show = getShow();
  return show ? { path: `/api/media/${show.coverId}`, alt: "" } : null;
}

/** Where an episode's sound lives for podcast apps: the file name tells them what it is. */
export function enclosurePath(post: Post): string {
  return `/podcast/audio/${post.id}.${audioOf(post)?.mime === "audio/mp4" ? "m4a" : "mp3"}`;
}
/** What our own player plays: public episodes count as downloads, followers-only ones have no public address. */
export function playPath(post: Post): string {
  return post.visibility === "public" ? enclosurePath(post) : (audioOf(post)?.path ?? "");
}

/* ---- replies at a moment, and replies kept for a later episode ---- */

export type EpisodeReply = {
  uri: string;
  name: string;
  handle: string | null;
  avatar: string | null;
  text: string;
  warning: string | null;
  /** the moment it is about, in seconds */
  at: number | null;
  when: string;
  /** what it answers, on the page with all replies */
  about: { label: string; href: string; question: string | null } | null;
  kept: boolean;
  answered: { number: number; at: number | null } | null;
};

/** Mentions in front are how a reply finds its way; the words start after them. */
export function replyWords(text: string): { at: number | null; text: string } {
  const words = withoutLeadingMention(text, config.handle).trim();
  const m = leadingTime(words);
  return m && m.rest ? { at: m.at, text: m.rest } : { at: null, text: words };
}

/** In the order of the episode; those about no moment come last. */
export const byMoment = <T extends { at: number | null; when: string }>(a: T, b: T) =>
  (a.at ?? Infinity) - (b.at ?? Infinity) || a.when.localeCompare(b.when);

export function episodeReplies(post: Post, { publicOnly }: { publicOnly: boolean }): EpisodeReply[] {
  const kept = db.prepare(
    `SELECT k.answered_at, e.number FROM kept_replies k LEFT JOIN episodes e ON e.post_id = k.answered_in WHERE k.object_uri = ?`,
  );
  return repliesTo(post.id, { publicOnly }).map((r) => {
    const k = kept.get(r.uri) as { answered_at: number | null; number: number | null } | undefined;
    return {
      uri: r.uri,
      name: r.name,
      handle: r.handle,
      avatar: r.avatar,
      warning: r.warning,
      ...replyWords(r.text),
      when: r.at,
      about: null,
      kept: k != null,
      answered: k?.number != null ? { number: k.number, at: k.answered_at } : null,
    };
  });
}

/** Everything listeners said, about any episode or an answer to a question of hers: newest first. */
export function allReplies(): EpisodeReply[] {
  const posts = (
    db.prepare("SELECT id FROM posts WHERE kind = 'episode' UNION SELECT post_id FROM listener_questions").all() as { id: string }[]
  ).flatMap(({ id }) => getPost(id) ?? []);
  return posts
    .flatMap((post) =>
      episodeReplies(post, { publicOnly: false }).map((r) => ({
        ...r,
        about: post.episode
          ? { label: `Episode ${post.episode.number}`, href: `/podcast/${post.episode.number}`, question: null }
          : { label: "Your question", href: `/posts/${post.id}`, question: post.body },
      })),
    )
    .sort((a, b) => b.when.localeCompare(a.when));
}

export const keptReplies = () => allReplies().filter((r) => r.kept && !r.answered);

export function keepReply(uri: string, keep: boolean): void {
  if (keep) db.prepare("INSERT OR IGNORE INTO kept_replies (object_uri, kept_at) VALUES (?, ?)").run(uri, new Date().toISOString());
  else db.prepare("DELETE FROM kept_replies WHERE object_uri = ? AND answered_in IS NULL").run(uri);
}

export function markAnswered(uri: string, postId: string, at: number | null): boolean {
  return (
    Number(db.prepare("UPDATE kept_replies SET answered_in = ?, answered_at = ? WHERE object_uri = ? AND answered_in IS NULL").run(postId, at, uri).changes) > 0
  );
}

export function markQuestion(postId: string): void {
  db.prepare("INSERT OR IGNORE INTO listener_questions (post_id) VALUES (?)").run(postId);
}

export type Answered = { uri: string; name: string; handle: string | null; avatar: string | null; text: string; at: number | null };

/** The replies answered in this episode, in its order. Others only see replies their authors made public. */
export function answeredIn(post: Post, { publicOnly }: { publicOnly: boolean }): Answered[] {
  const rows = db
    .prepare(
      `SELECT k.object_uri, k.answered_at, i.actor_name, i.actor_handle, i.actor_avatar, i.actor_uri, i.content, i.object_json
         FROM kept_replies k JOIN inbox_items i ON i.object_uri = k.object_uri AND i.activity_type = 'Create' AND i.direct = 0
        WHERE k.answered_in = ? ORDER BY k.answered_at`,
    )
    .all(post.id) as { object_uri: string; answered_at: number | null; actor_name: string | null; actor_handle: string | null; actor_avatar: string | null; actor_uri: string; content: string | null; object_json: string | null }[];
  return rows
    .filter((r) => !publicOnly || isPublicObject(r.object_json))
    .map((r) => ({
      uri: r.object_uri,
      name: r.actor_name || r.actor_handle || r.actor_uri,
      handle: r.actor_handle,
      avatar: r.actor_avatar,
      text: replyWords(r.content ?? "").text,
      at: r.answered_at,
    }));
}

/** What the composer needs once she picks an audio file. */
export function podcastForComposer() {
  const show = getShow();
  const profile = getProfile();
  return {
    show: show && { title: show.title, cover: `/api/media/${show.coverId}` },
    author: profile.name,
    number: nextEpisodeNumber(),
    lead: (getSetting("podcast_lead") === "picture" ? "picture" : "text") as "text" | "picture",
    kept: keptReplies().map(({ uri, name, avatar, handle, text }) => ({ uri, name, avatar, handle, text })),
  };
}
export type ComposerPodcast = ReturnType<typeof podcastForComposer>;
