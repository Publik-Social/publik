/**
 * JSON shapes for the native app (app/api/app/**): profile header and feed
 * posts serialized once, so every endpoint returns the same view of the
 * canonical store. Media and avatar fields carry the site's own paths
 * ("/api/media/…") — the app joins them onto the server it logged in to, so
 * the same API works in local dev and in production. Seed rows whose file is
 * a `data:` URI can't be fetched by a native client, so they serialize as
 * url: null and the app shows a placeholder.
 */
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { reactionsFor, type Reactions } from "@/lib/reactions";
import type { MediaRow, NewMediaRef, Post } from "@/lib/posts";

function mediaPath(pathname: string | null): string | null {
  if (!pathname || !pathname.startsWith("/")) return null; // data: URIs and friends → not fetchable
  return pathname;
}

export function serializeMedia(m: MediaRow) {
  return {
    id: m.id,
    type: m.media_type, // "image" | "video"
    mime: m.mime,
    alt: m.alt_text,
    width: m.width,
    height: m.height,
    url: mediaPath(m.path),
  };
}

/** The profile block every authenticated response starts with. */
export function appProfile() {
  const p = getProfile();
  return {
    name: p.name,
    tagline: p.tagline,
    bio: p.bio,
    handle: config.displayHandle,
    avatarUrl: mediaPath(p.avatarUrl),
    headerUrl: mediaPath(p.headerUrl),
  };
}

/**
 * The app doesn't know episodes yet, so one reaches it as a link-out
 * article: the title and picture, opening the episode's page to listen.
 */
export const appKind = (kind: string) => (kind === "episode" ? "article" : kind);

/** One feed post: everything the app renders, in camelCase. */
export function serializePost(post: Post, reactions?: Reactions) {
  const acts = reactions ?? reactionsFor(post.id);
  return {
    id: post.id,
    kind: appKind(post.kind), // note | photo | article | video | story
    title: post.title,
    subtitle: post.subtitle,
    body: post.body,
    /** external link for link-out articles, when set */
    link: post.episode ? `${config.origin.replace(/\/$/, "")}/podcast/${post.episode.number}` : post.url,
    /** a published full article's local address: /a/{slug} */
    slug: post.full_article ? post.slug : null,
    publishedAt: post.published_at ?? post.created_at,
    editedAt: post.edited_at,
    visibility: post.visibility, // public | private (followers only)
    inReplyToHandle: post.reply_to_handle,
    readingMinutes: post.reading_minutes,
    reactions: {
      replies: acts?.replies ?? 0,
      boosts: acts?.boosts ?? 0,
      likes: acts?.likes ?? 0,
    },
    media: post.media.filter((m) => m.media_type !== "audio").map(serializeMedia),
    /** a full essay's cover; its other pictures belong inside the text */
    cover: post.cover ? serializeMedia(post.cover) : null,
  };
}

/**
 * The media a composer staged through POST /api/media: ids, plus alt text
 * and optional pixel size, the same shape the web form sends.
 */
export function appMediaRefs(value: unknown): NewMediaRef[] {
  const size = (n: unknown) => (typeof n === "number" && Number.isInteger(n) && n > 0 && n < 20000 ? n : undefined);
  return (Array.isArray(value) ? value : [])
    .filter((m): m is { id: string; alt_text?: unknown; width?: unknown; height?: unknown } => typeof m?.id === "string")
    .map((m) => ({ id: m.id, alt_text: typeof m.alt_text === "string" ? m.alt_text : undefined, width: size(m.width), height: size(m.height) }));
}
