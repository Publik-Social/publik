/**
 * Her reposts, for her page (Everything): what she boosted, drawn from the
 * copy of the post that reached this server (inbox_items). Only public
 * posts can be reposted (lib/interactions isPublicPost), so these are fine
 * to show visitors too, as Mastodon does.
 */
import { after } from "next/server";
import { db } from "@/db/client";
import { fetchActorCards, knownPerson } from "@/lib/actor-cards";
import { articleOf, articleSummary, mentionsOf, originOf, type Mention, type RemoteArticle } from "@/lib/social";
import { episodeOf, type EpisodeCard } from "@/lib/episode-note";
import { mediaFromJson, type ExtractedMedia } from "@/lib/threading";
import { stripHtml } from "@/lib/text";

export type Repost = {
  object_uri: string;
  /** when she reposted it */
  at: string;
  author: { uri: string; name: string | null; handle: string | null; avatar: string | null };
  text: string | null;
  media: ExtractedMedia[];
  episode: EpisodeCard | null;
  /** an essay: shown as a card with its title, not as its text */
  article: (RemoteArticle & { subtitle: string | null }) | null;
  /** the post's own web page, when the original says so */
  url: string | null;
  /** who it @mentions, so the text can link them */
  mentions: Mention[];
};

function urlOf(objectJson: string | null): string | null {
  try {
    const o = JSON.parse(objectJson ?? "{}") as { url?: unknown };
    const u = Array.isArray(o.url) ? o.url[0] : o.url;
    const href = typeof u === "string" ? u : (u as { href?: unknown } | undefined)?.href;
    return typeof href === "string" && /^https?:\/\//.test(href) ? href : null;
  } catch {
    return null;
  }
}

/** Newest first; `since` drops reposts older than that ISO time (to match a page of posts). */
export function listReposts({ since = null, limit = 60 }: { since?: string | null; limit?: number } = {}): Repost[] {
  const sent = db
    .prepare(
      `SELECT object_uri, author_uri, created_at FROM boosts_sent
        ${since ? "WHERE created_at >= ?" : ""} ORDER BY created_at DESC LIMIT ?`,
    )
    .all(...(since ? [since, limit] : [limit])) as { object_uri: string; author_uri: string; created_at: string }[];
  const copyOf = db.prepare(
    `SELECT activity_type, actor_uri, actor_name, actor_handle, actor_avatar, content, media_json, object_json
       FROM inbox_items WHERE object_uri = ?
      ORDER BY (activity_type = 'Create') DESC, (content IS NOT NULL) DESC LIMIT 1`,
  );
  // reposted from someone's profile page: the post was seen there, not in her inbox
  const seenOnProfile = db.prepare("SELECT object_json FROM remote_objects WHERE object_uri = ?");
  const unknown = new Set<string>();
  const list = sent.map((s) => {
    const fromProfile = () => {
      const r = seenOnProfile.get(s.object_uri) as { object_json: string } | undefined;
      if (!r) return undefined;
      let content: string | null = null;
      try {
        const c = (JSON.parse(r.object_json) as { content?: unknown }).content;
        content = typeof c === "string" ? c : null;
      } catch {}
      return { activity_type: "Seen", actor_uri: s.author_uri, actor_name: null, actor_handle: null, actor_avatar: null, content, media_json: null, object_json: r.object_json };
    };
    const row = (copyOf.get(s.object_uri) ?? fromProfile()) as
      | {
          activity_type: string;
          actor_uri: string;
          actor_name: string | null;
          actor_handle: string | null;
          actor_avatar: string | null;
          content: string | null;
          media_json: string | null;
          object_json: string | null;
        }
      | undefined;
    const author =
      row?.activity_type === "Create"
        ? { uri: row.actor_uri, name: row.actor_name, handle: row.actor_handle, avatar: row.actor_avatar }
        : (originOf(row?.object_json ?? JSON.stringify({ attributedTo: s.author_uri })) ?? {
            uri: s.author_uri,
            name: null,
            handle: null,
            avatar: null,
          });
    let media: ExtractedMedia[] = [];
    try {
      media = row?.media_json ? (JSON.parse(row.media_json) as ExtractedMedia[]) : mediaFromJson(row?.object_json ?? null);
    } catch {}
    // a copy that arrived without its author's name borrows it from another of their posts
    if (!author.name && !author.handle) {
      const known = db
        .prepare(
          `SELECT actor_name, actor_handle, actor_avatar FROM inbox_items
            WHERE actor_uri = ? AND (actor_name IS NOT NULL OR actor_handle IS NOT NULL)
            ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT 1`,
        )
        .get(author.uri) as { actor_name: string | null; actor_handle: string | null; actor_avatar: string | null } | undefined;
      if (known) Object.assign(author, { name: known.actor_name, handle: known.actor_handle, avatar: author.avatar ?? known.actor_avatar });
    }
    // reposted from their profile or from someone's repost: the copy carries no
    // name or picture, so use what's known and look the rest up after the page
    if (!author.name || !author.handle || !author.avatar) {
      const known = knownPerson(author.uri);
      Object.assign(author, {
        name: author.name ?? known.name,
        handle: author.handle ?? known.handle,
        avatar: author.avatar ?? known.avatar,
      });
      if (!author.avatar || !author.name) unknown.add(author.uri);
    }
    const text = row?.content ? stripHtml(row.content).trim() || null : null;
    const article = articleOf(row?.object_json ?? null);
    return { object_uri: s.object_uri, at: s.created_at, author, text, media, url: urlOf(row?.object_json ?? null) ?? s.object_uri, mentions: mentionsOf(row?.object_json ?? null), episode: episodeOf(row?.object_json), article: article && { ...article, subtitle: articleSummary(row?.object_json ?? null) } };
  });
  if (unknown.size > 0) {
    try {
      after(() => fetchActorCards([...unknown]).then(() => undefined));
    } catch {
      // outside a request (scripts): nothing to look up after
    }
  }
  return list;
}
