/** The reading model: inbox items, following, and the threaded stream. */
import type { LinkCard } from "@/lib/link-card";
import type { QuoteCard } from "@/lib/quote-card";
import { db, newId } from "@/db/client";
import { stripHtml } from "@/lib/text";
import { sameServer } from "@/lib/authorship";
import { isPublicObject, tagsActor } from "@/lib/addressing";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { localPostIdOf } from "@/lib/activity";
import { essayNoteOf } from "@/lib/note-essay";
import { episodeOf, type EpisodeCard } from "@/lib/episode-note";
import { mediaFromJson } from "@/lib/attachments";
import { DIRECT_KNOWN } from "@/lib/direct";
import { hiddenActors } from "@/lib/muted";
import { showSensitive, warningOf } from "@/lib/sensitive";
import { languageOf, readLanguages, readsLanguage } from "@/lib/languages";

export type InboxItem = {
  id: string;
  activity_type: string;
  activity_id: string | null;
  actor_uri: string;
  actor_name: string | null;
  actor_avatar: string | null;
  actor_handle: string | null;
  object_uri: string | null;
  kind: string | null;
  summary: string | null;
  content: string | null;
  media_json: string | null;
  in_reply_to: string | null;
  is_mention: number;
  direct: number;
  occurred_at: string | null;
  read_at: string | null;
};

export type FollowingRow = {
  actor_uri: string;
  handle: string | null;
  name: string | null;
  state: "pending" | "accepted";
  followed_at: string;
  /** their picture, from a post of theirs that reached her or their cached profile */
  avatar?: string | null;
};

export type ThreadParticipant = {
  actorUri: string;
  actorHandle: string | null;
  actorName: string | null;
  actorAvatar: string | null;
  lastSeen: string;
};

export type FollowingItem = {
  id: string;
  activity_type: string;
  actor_uri: string;
  actor_name: string | null;
  actor_avatar: string | null;
  actor_handle: string | null;
  object_uri: string | null;
  kind: string | null;
  summary: string | null;
  content: string | null;
  media_json: string | null;
  in_reply_to: string | null;
  is_mention: number;
  direct: number;
  occurred_at: string | null;
  read_at: string | null;
  /** addressed to Public — only these may be boosted */
  boostable?: boolean;
  /** the group it belongs to, as the server knows it: a reply goes there (lib/joined-groups groupOfPost) */
  replyGroup?: { actorUri: string; name: string | null; handle: string; private: boolean } | null;
  /** her own reply (from posts), merged in so it nests under its parent */
  mine?: boolean;
  /** an Article (long read): shown as a card that opens it on its own site */
  article?: RemoteArticle | null;
  /** a podcast episode from another Publik (lib/episode-note) */
  episode?: EpisodeCard | null;
  /** marked sensitive by its author: the warning it folds behind (lib/sensitive) */
  warning?: string | null;
  /** counts as their server reported them when the post arrived (snapshot) */
  likes?: number | null;
  shares?: number | null;
  /** replies to it that reached her */
  replies?: number;
  /** a repost: whoever wrote the reposted post (the row's actor is the reposter) */
  origin?: { uri: string; name: string | null; handle: string | null; avatar: string | null } | null;
  /** everyone she follows who reposted this post, newest first (one card per post, however many reposts) */
  reposters?: { uri: string; name: string | null; handle: string | null }[];
  /** the people it @mentions (its Mention tags), so the text can link them */
  mentions?: Mention[];
  /** what its author said it is written in (contentMap), when they said */
  language?: string | null;
  /** from a blog or newsletter she follows by its feed (lib/blogs): the post's own page, and its site */
  blog?: { id: string; site: string; url: string } | null;
  /** the post it quotes, once checked (lib/quotes) */
  quote?: QuoteCard | null;
  /** what the link in it leads to (lib/link-cards) */
  card?: LinkCard | null;
  /** held at the top of its author's profile (their featured collection); set on profile pages only */
  pinned?: boolean;
};

/** "@user@domain" and where that account lives. */
export type Mention = { name: string; href: string };

/** Mention tags of an object. Same-server mentions ("@user") get the domain of their address. */
export function mentionsOf(objectJson: string | null): Mention[] {
  try {
    const tags = (JSON.parse(objectJson ?? "{}") as { tag?: unknown }).tag;
    const list = Array.isArray(tags) ? tags : tags ? [tags] : [];
    const out: Mention[] = [];
    for (const t of list as { type?: unknown; name?: unknown; href?: unknown }[]) {
      if (t?.type !== "Mention" || typeof t.href !== "string" || typeof t.name !== "string") continue;
      let href: URL;
      try {
        href = new URL(t.href);
      } catch {
        continue;
      }
      if (href.protocol !== "https:" && href.protocol !== "http:") continue;
      const bare = t.name.replace(/^@/, "");
      const name = "@" + (bare.includes("@") ? bare : `${bare}@${href.host}`);
      out.push({ name, href: href.toString() });
    }
    return out;
  } catch {
    return [];
  }
}

/** totalItems of an ActivityStreams collection value, when it is a number. */
function totalOf(value: unknown): number | null {
  if (value && typeof value === "object" && typeof (value as { totalItems?: unknown }).totalItems === "number") {
    return (value as { totalItems: number }).totalItems;
  }
  return null;
}

/** Counts carried in a stored object (Mastodon sends likes/shares as Collections with totalItems). */
export function countsOf(objectJson: string | null): { likes: number | null; shares: number | null } {
  if (!objectJson) return { likes: null, shares: null };
  try {
    const o = JSON.parse(objectJson) as Record<string, unknown>;
    return { likes: totalOf(o.likes), shares: totalOf(o.shares) };
  } catch {
    return { likes: null, shares: null };
  }
}

/** The author URI of a stored object (attributedTo: a string, an object with id, or a list). */
function authorUriOf(objectJson: string | null): string | null {
  if (!objectJson) return null;
  try {
    const a = (JSON.parse(objectJson) as { attributedTo?: unknown }).attributedTo;
    const first = Array.isArray(a) ? a[0] : a;
    const uri = typeof first === "string" ? first : first && typeof first === "object" ? (first as { id?: unknown }).id : null;
    return typeof uri === "string" && /^https?:\/\//.test(uri) ? uri : null;
  } catch {
    return null;
  }
}

/**
 * Who wrote a reposted post, from what is already known locally: their own
 * posts in the inbox, the following list, or a cached profile. Unknown
 * authors still get their address so the line is never blank.
 */
export function originOf(objectJson: string | null): FollowingItem["origin"] {
  const uri = authorUriOf(objectJson);
  if (!uri) return null;
  const seen = db
    .prepare(
      `SELECT actor_name, actor_handle, actor_avatar FROM inbox_items
       WHERE actor_uri = ? AND activity_type = 'Create' AND (actor_name IS NOT NULL OR actor_handle IS NOT NULL)
       ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT 1`,
    )
    .get(uri) as { actor_name: string | null; actor_handle: string | null; actor_avatar: string | null } | undefined;
  if (seen?.actor_name || seen?.actor_handle) {
    return { uri, name: seen.actor_name, handle: seen.actor_handle, avatar: seen.actor_avatar };
  }
  const followed = db.prepare("SELECT name, handle FROM following WHERE actor_uri = ?").get(uri) as
    | { name: string | null; handle: string | null }
    | undefined;
  const cached = db.prepare("SELECT profile_json FROM remote_actors WHERE actor_uri = ?").get(uri) as { profile_json: string } | undefined;
  let profile: { name?: string; handle?: string; avatar?: string | null } = {};
  try {
    if (cached) profile = JSON.parse(cached.profile_json);
  } catch {}
  return {
    uri,
    name: followed?.name ?? profile.name ?? null,
    handle: followed?.handle ?? profile.handle ?? null,
    avatar: profile.avatar ?? null,
  };
}

export type RemoteArticle = { title: string; url: string; image: string | null };

const httpUrl = (v: unknown): string | null => (typeof v === "string" && /^https?:\/\//.test(v) ? v : null);

/** The first web address in an ActivityStreams url/image value: a string, a Link/Image, or a list of them. */
function hrefOf(value: unknown): string | null {
  if (Array.isArray(value)) {
    // prefer the HTML page when a list offers several formats
    const html = value.find((v) => v && typeof v === "object" && (v as { mediaType?: unknown }).mediaType === "text/html");
    for (const v of html ? [html, ...value] : value) {
      const h = hrefOf(v);
      if (h) return h;
    }
    return null;
  }
  if (value && typeof value === "object") {
    const o = value as { href?: unknown; url?: unknown };
    return httpUrl(o.href) ?? hrefOf(o.url);
  }
  return httpUrl(value);
}

/** Title, address and cover of a stored Article (or an essay sent as a Note), or null for anything else. */
export function articleOf(objectJson: string | null): RemoteArticle | null {
  if (!objectJson) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(objectJson);
  } catch {
    return null;
  }
  const types = Array.isArray(o.type) ? o.type : [o.type];
  if (!types.includes("Article") && !essayNoteOf(o)) return null;
  const nameMap = o.nameMap && typeof o.nameMap === "object" ? Object.values(o.nameMap as Record<string, unknown>) : [];
  const title = [o.name, ...nameMap].find((n): n is string => typeof n === "string" && n.trim() !== "");
  const url = hrefOf(o.url) ?? httpUrl(o.id);
  if (!title || !url) return null;
  return { title: title.trim(), url, image: hrefOf(o.image) };
}

/** The subtitle a stored Article came with, as plain text; null for anything else. */
export function articleSummary(objectJson: string | null): string | null {
  if (!articleOf(objectJson)) return null;
  const o = JSON.parse(objectJson!) as { summary?: unknown; summaryMap?: unknown };
  const map = o.summaryMap && typeof o.summaryMap === "object" ? Object.values(o.summaryMap) : [];
  const summary = [o.summary, ...map].flat().find((v): v is string => typeof v === "string" && v.trim() !== "");
  return summary ? stripHtml(summary) || null : null;
}

export type StreamRow = {
  item: FollowingItem;
  depth: 0 | 1 | 2;
  unknownParent: boolean;
  replyingToMine: boolean;
  /** the top-level post this row hangs under (render groups by it) */
  rootId: string;
  /** a reply to somebody else, kept behind "Show 3 replies" */
  tucked?: boolean;
};

export function deriveKind(
  input: { types?: string[]; hasMedia?: boolean; summary?: boolean },
): "note" | "photo" | "article" | "video" | "story" | "episode" {
  if (input.types?.includes("Video")) return "video";
  if (input.types?.includes("Audio")) return "episode";
  if (input.types?.includes("Article") || (input.hasMedia !== true && input.summary === true)) return "article";
  if (input.types?.includes("Image")) return "photo";
  if (input.hasMedia) return "photo";
  return "note";
}

/**
 * A repost's photos and kind, read from the boosted post's stored copy.
 * The Announce row used to keep only the text, so a reposted photo post
 * (from Pixelfed, Mastodon, anywhere) showed up on the feed as bare words.
 */
export function boostedShape(objectJson: string | null): { media: ReturnType<typeof mediaFromJson>; kind: ReturnType<typeof deriveKind> } {
  const media = mediaFromJson(objectJson).filter((m) => /^https?:\/\//.test(m.url));
  let type = "";
  let summary = false;
  try {
    const o = JSON.parse(objectJson ?? "{}") as { type?: unknown; summary?: unknown };
    type = typeof o.type === "string" ? o.type : "";
    summary = typeof o.summary === "string" && o.summary !== "";
  } catch {}
  const kind = media.some((m) => m.type === "video") ? "video" : media.some((m) => m.type === "audio") ? "episode" : deriveKind({ types: [type], hasMedia: media.length > 0, summary });
  return { media, kind };
}

/** One row per object per activity type — re-deliveries and updates overwrite. */
export function upsertInboxItem(row: {
  activityType: string;
  activityId?: string | null;
  actorUri: string;
  actorName?: string | null;
  actorAvatar?: string | null;
  actorHandle?: string | null;
  objectUri?: string | null;
  kind?: string | null;
  summary?: string | null;
  content?: string | null;
  media?: unknown[] | null;
  inReplyTo?: string | null;
  isMention?: boolean;
  direct?: boolean;
  occurredAt?: string | null;
  objectJson?: string | null;
}): void {
  // a repost carries the boosted post's photos and kind, unless the caller already read them
  if (row.activityType === "Announce" && row.objectJson && !row.media?.length) {
    const shape = boostedShape(row.objectJson);
    row = { ...row, media: shape.media, kind: row.kind ?? shape.kind };
  }
  // A post is one row however often it arrives (Create/Update share it).
  // Boosts and likes are one row PER ACTOR: keyed by the activity, else by
  // actor + object so a re-delivery still dedupes.
  const id =
    row.activityType === "Create" && row.objectUri != null
      ? `Create:${row.objectUri}`
      : (row.activityId ??
        (row.objectUri != null
          ? `${row.activityType}:${row.actorUri}:${row.objectUri}`
          : `${row.activityType}:${row.actorUri}:${newId()}`));
  // a stored row is its sender's to change, nobody else's; except a post filed
  // under someone from another server, which gives way to its real writer
  const stored = db.prepare("SELECT actor_uri FROM inbox_items WHERE id = ?").get(id) as { actor_uri: string } | undefined;
  if (stored && stored.actor_uri !== row.actorUri && (row.activityType !== "Create" || sameServer(stored.actor_uri, row.objectUri))) return;
  db.prepare(
    `INSERT INTO inbox_items
       (id, activity_type, activity_id, actor_uri, actor_name, actor_avatar, actor_handle,
        object_uri, kind, summary, content, media_json, in_reply_to,
        is_mention, direct, occurred_at, object_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       activity_id=excluded.activity_id,
       actor_avatar=CASE WHEN actor_uri = excluded.actor_uri THEN actor_avatar ELSE excluded.actor_avatar END,
       actor_uri=excluded.actor_uri,
       -- an edit doesn't say who wrote it: the name stays
       actor_name=CASE WHEN actor_uri = excluded.actor_uri THEN COALESCE(excluded.actor_name, actor_name) ELSE excluded.actor_name END,
       actor_handle=CASE WHEN actor_uri = excluded.actor_uri THEN COALESCE(excluded.actor_handle, actor_handle) ELSE excluded.actor_handle END,
       kind=excluded.kind,
       summary=excluded.summary,
       content=excluded.content,
       media_json=excluded.media_json,
       occurred_at=excluded.occurred_at,
       object_json=excluded.object_json,
       -- a post seen first without its addressing (fetched for a thread,
       -- or an edit) is still a mention / DM once the real delivery says so
       is_mention=MAX(is_mention, excluded.is_mention),
       direct=MAX(direct, excluded.direct),
       in_reply_to=COALESCE(in_reply_to, excluded.in_reply_to)`,
  ).run(
    id,
    row.activityType,
    row.activityId ?? null,
    row.actorUri,
    row.actorName ?? null,
    row.actorAvatar ?? null,
    row.actorHandle ?? null,
    row.objectUri ?? null,
    row.kind ?? null,
    row.summary ?? null,
    stripHtml(row.content ?? ""),
    row.media && row.media.length > 0 ? JSON.stringify(row.media) : null,
    row.inReplyTo ?? null,
    row.isMention || tagsActor(row.objectJson, `${config.origin}/users/${config.handle}`) ? 1 : 0,
    row.direct ? 1 : 0,
    row.occurredAt ?? new Date().toISOString(),
    row.objectJson ?? null,
  );
}

export function listInboxItems(): InboxItem[] {
  const rows = db
    .prepare("SELECT * FROM inbox_items ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT 200")
    .all() as unknown as InboxItem[];
  return rows.map((r) => ({ ...r }));
}

export function findInboxByObjectUri(objectUri: string): InboxItem | null {
  const row = db.prepare("SELECT * FROM inbox_items WHERE object_uri = ? LIMIT 1").get(objectUri) as
    | InboxItem
    | undefined;
  return row ? { ...row } : null;
}

/** A Delete only removes what its own actor sent — not someone else's boost or like of that URI. */
export function deleteInboxItem(objectUri: string, actorUri: string): void {
  db.prepare("DELETE FROM inbox_items WHERE object_uri = ? AND actor_uri = ?").run(objectUri, actorUri);
}

/**
 * Undo of a Like or Announce: drop that actor's row, matched by the original
 * activity id or (when the Undo only names the object) by type + object.
 */
export function removeUndone(row: {
  activityType: "Like" | "Announce";
  actorUri: string;
  activityId?: string | null;
  objectUri?: string | null;
}): number {
  const result = db
    .prepare(
      `DELETE FROM inbox_items
       WHERE activity_type = ? AND actor_uri = ?
         AND ((? IS NOT NULL AND activity_id = ?) OR (? IS NOT NULL AND object_uri = ?))`,
    )
    .run(
      row.activityType,
      row.actorUri,
      row.activityId ?? null,
      row.activityId ?? null,
      row.objectUri ?? null,
      row.objectUri ?? null,
    );
  return Number(result.changes);
}

export function repliesToObject(objectUri: string): InboxItem[] {
  // replies cite whatever origin the post was published under — match by tail
  const postId = objectUri.split("/posts/")[1];
  if (!postId) return [];
  const rows = db
    .prepare(
      "SELECT * FROM inbox_items WHERE activity_type = 'Create' AND in_reply_to LIKE '%' || ? ORDER BY COALESCE(occurred_at, created_at) ASC",
    )
    .all("/posts/" + postId) as unknown as InboxItem[];
  return rows.map((r) => ({ ...r }));
}

/**
 * The followed-people stream rows: public Create + Announce, DMs excluded.
 * With an actor, only theirs (their profile page: what reached her,
 * followers-only posts included, which their outbox never shows).
 */
export function listFollowingRows(actorUri?: string): FollowingItem[] {
  return rowsWhere(actorUri ? "AND actor_uri = ?" : "", actorUri ? [actorUri] : [], Boolean(actorUri));
}

/**
 * The newest posts of people she follows, without replies to others. Read on
 * their own, or a day of chatter would push everyone's posts past the limit.
 */
const FEED_POSTS = `AND actor_uri IN (SELECT value FROM json_each(?))
  AND (activity_type = 'Announce' OR in_reply_to IS NULL OR EXISTS (
    SELECT 1 FROM inbox_items p WHERE p.object_uri = inbox_items.in_reply_to AND p.activity_type = 'Create' AND p.actor_uri = inbox_items.actor_uri))`;

/** Everything that answers these posts, and the answers to those, a few steps down. */
function repliesUnder(uris: string[]): FollowingItem[] {
  const out = new Map<string, FollowingItem>();
  let level = uris;
  for (let step = 0; step < 6 && level.length > 0; step++) {
    const found = rowsWhere("AND activity_type = 'Create' AND in_reply_to IN (SELECT value FROM json_each(?))", [JSON.stringify(level)]).filter((r) => !out.has(r.id));
    for (const r of found) out.set(r.id, r);
    level = found.flatMap((r) => (r.object_uri ? [r.object_uri] : []));
  }
  return [...out.values()];
}

/**
 * Posts by these people and groups that fit a condition on one value, newest
 * first (lib/feed-search). Her own come from posts, except those a group passed on.
 */
export function listFeedRows(condition: string, value: string, sources: Set<string>): FollowingItem[] {
  const found = rowsWhere(`AND actor_uri IN (SELECT value FROM json_each(?)) AND ${condition}`, [JSON.stringify([...sources]), value]);
  const toGroup = db.prepare("SELECT 1 FROM posts WHERE id = ? AND to_group IS NOT NULL");
  return collapseReposts(
    found.filter((r) => {
      const own = r.activity_type === "Announce" ? localPostIdOf(r.object_uri) : null;
      return !own || toGroup.get(own) != null;
    }),
    sources,
  );
}

function rowsWhere(where: string, params: string[], profile = false): FollowingItem[] {
  const rows = db
    .prepare(
      `SELECT id, direct, activity_type, actor_uri, actor_name, actor_avatar, actor_handle, object_uri, kind, summary,
              content, media_json, in_reply_to, is_mention, occurred_at, read_at, object_json,
              (SELECT COUNT(*) FROM inbox_items c
                WHERE c.activity_type = 'Create' AND c.in_reply_to IS NOT NULL AND c.in_reply_to = inbox_items.object_uri) AS replies
       FROM inbox_items
       WHERE activity_type IN ('Create', 'Announce') AND direct = 0 ${where}
       ORDER BY COALESCE(occurred_at, created_at) DESC
       LIMIT 120`,
    )
    .all(...params) as unknown as (FollowingItem & { object_json: string | null })[];
  // the raw object stays server-side; the client only needs the verdict
  // a row that arrived without its author's name borrows it from another of their posts
  const known = db.prepare(
    `SELECT actor_name, actor_handle FROM inbox_items
      WHERE actor_uri = ? AND (actor_name IS NOT NULL OR actor_handle IS NOT NULL)
      ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT 1`,
  );
  // posts marked sensitive stay out unless she chose to see them (folded)
  const showing = showSensitive();
  // people she muted or blocked, and reposts of their posts, stay out of the feed
  // (on their own profile page she still sees what reached her)
  const hidden = profile ? new Set<string>() : hiddenActors();
  return rows.flatMap(({ object_json, ...r }) => {
    const warning = warningOf(object_json, r.summary);
    if (warning && !showing) return [];
    if (hidden.has(r.actor_uri)) return [];
    if (r.activity_type === "Announce" && hidden.size > 0) {
      const author = authorUriOf(object_json);
      if (author && hidden.has(author)) return [];
    }
    return [{
    ...r,
    // a repost's row keeps the essay's text, not its subtitle: read that from the copy
    summary: r.summary ?? (r.activity_type === "Announce" ? articleSummary(object_json) : null),
    // reposts stored before they kept their photos: read them from the copy
    ...(r.activity_type === "Announce" && !r.media_json && object_json
      ? (({ media, kind }) => (media.length ? { media_json: JSON.stringify(media), kind } : {}))(boostedShape(object_json))
      : {}),
    warning,
    ...(!r.actor_name && !r.actor_handle
      ? ((known.get(r.actor_uri) as { actor_name: string | null; actor_handle: string | null } | undefined) ?? {})
      : {}),
    replies: Number(r.replies ?? 0),
    boostable: isPublicObject(object_json),
    article: articleOf(object_json),
    episode: episodeOf(object_json),
    ...countsOf(object_json),
    origin: r.activity_type === "Announce" ? originOf(object_json) : null,
    mentions: mentionsOf(object_json),
    language: languageOf(object_json),
    }];
  });
}

/** Conversation discovery: strangers present in threads, not followed yet. */
export function listThreadParticipants(displayHandle: string, handle: string): ThreadParticipant[] {
  const rows = db
    .prepare(
      `SELECT actor_uri AS "actorUri", MAX(actor_name) AS "actorName",
              MAX(CASE WHEN actor_handle IS NOT NULL THEN actor_handle END) AS "actorHandle",
              MAX(actor_avatar) AS "actorAvatar",
              MAX(COALESCE(occurred_at, created_at)) AS "lastSeen"
       FROM inbox_items
       WHERE activity_type = 'Create'
         AND (actor_handle IS NULL OR actor_handle != ?)
         AND (actor_uri NOT LIKE '%' || '/users/' || ?)
         AND actor_uri NOT IN (SELECT actor_uri FROM following)
       GROUP BY actor_uri
       ORDER BY "lastSeen" DESC
       LIMIT 12`,
    )
    .all(`@${displayHandle}@`, handle) as unknown as ThreadParticipant[];
  return rows.map((r) => ({ ...r }));
}

/** The following list. */
export function listFollowing(): FollowingRow[] {
  const rows = db
    .prepare(
      `SELECT f.actor_uri, f.handle, f.name, f.state, f.followed_at,
              (SELECT i.actor_avatar FROM inbox_items i WHERE i.actor_uri = f.actor_uri AND i.actor_avatar IS NOT NULL
                ORDER BY i.created_at DESC LIMIT 1) AS avatar,
              (SELECT r.profile_json FROM remote_actors r WHERE r.actor_uri = f.actor_uri) AS profile_json
         FROM following f ORDER BY f.followed_at DESC`,
    )
    .all() as unknown as (FollowingRow & { profile_json: string | null })[];
  return rows.map(({ profile_json, ...r }) => {
    if (r.avatar || !profile_json) return { ...r };
    try {
      const p = JSON.parse(profile_json) as { avatar?: unknown };
      return { ...r, avatar: typeof p.avatar === "string" ? p.avatar : null };
    } catch {
      return { ...r };
    }
  });
}

/** true when she follows (or asked to follow) this actor */
export function markFollowingAccepted(actorUri: string): boolean {
  return Number(db.prepare("UPDATE following SET state = 'accepted' WHERE actor_uri = ?").run(actorUri).changes) > 0;
}

export function removeFollowing(actorUri: string): void {
  db.prepare("DELETE FROM following WHERE actor_uri = ?").run(actorUri);
}

export function countFollowers(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM followers").get() as { n: number }).n;
}

/** Marking read is an inbox-of-DMs affordance — direct items only. */
export function markInboxRead(): void {
  db.prepare(
    `UPDATE inbox_items SET read_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE read_at IS NULL AND direct = 1 AND ${DIRECT_KNOWN}`,
  ).run();
}

/** Unread = unread direct messages (the inbox badge); requests and muted people don't count. */
export function unreadCount(): number {
  return (db
    .prepare(`SELECT COUNT(*) AS n FROM inbox_items WHERE direct = 1 AND read_at IS NULL
        AND actor_uri NOT IN (SELECT actor_uri FROM muted_people) AND ${DIRECT_KNOWN}`)
    .get() as { n: number }).n;
}


/**
 * Thread the followed-people stream: replies nest under the parent when we
 * have it; replies to her own posts stay in the stream WITH their context
 * flag (the inbox is direct messages only). "Hers" is matched by the
 * /posts/{id} tail on any host — the public origin changes (tunnels), see
 * repliesToObject.
 */
/**
 * Her replies as stream rows. They are read from posts every time (never
 * copied into inbox_items), so edits and deletes show up at once.
 */
export function myReplyRows(): FollowingItem[] {
  const rows = db
    .prepare(
      `SELECT id, body, in_reply_to, published_at FROM posts
       WHERE in_reply_to IS NOT NULL AND published_at IS NOT NULL`,
    )
    .all() as { id: string; body: string; in_reply_to: string; published_at: string }[];
  // her own picture, as on her other posts (it showed initials on her replies)
  const avatar = rows.length > 0 ? getProfile().avatarUrl : null;
  return rows.map((r) => ({
    id: `mine:${r.id}`,
    activity_type: "Create",
    actor_uri: `${config.origin}/users/${config.handle}`,
    actor_name: config.actorName ?? config.handle,
    actor_avatar: avatar,
    actor_handle: config.displayHandle,
    object_uri: `${config.origin}/posts/${r.id}`,
    kind: "note",
    summary: null,
    content: String(r.body),
    media_json: null,
    in_reply_to: String(r.in_reply_to),
    is_mention: 0,
    direct: 0,
    occurred_at: String(r.published_at),
    read_at: null,
    boostable: false,
    mine: true,
  }));
}

/**
 * One card per post. A post that arrived as itself and as one or more
 * reposts (or reposted by several people) is stored as several rows, one
 * per activity; the feed shows it once, at its newest moment, with
 * everyone who reposted it named on the card. Mastodon does the same
 * (it skips a boost when the post is already in the recent home feed).
 * `rows` must be newest first.
 */
export function collapseReposts(rows: FollowingItem[], followed?: Set<string>): FollowingItem[] {
  const byPost = new Map<string, FollowingItem[]>();
  for (const r of rows) {
    if (!r.object_uri) continue;
    const list = byPost.get(r.object_uri);
    if (list) list.push(r);
    else byPost.set(r.object_uri, [r]);
  }
  const out: FollowingItem[] = [];
  const done = new Set<string>();
  for (const r of rows) {
    const all = r.object_uri ? byPost.get(r.object_uri) : undefined;
    if (!all || all.length === 1) {
      out.push(r);
      continue;
    }
    if (done.has(r.object_uri!)) continue;
    done.add(r.object_uri!);
    // the card stands for the newest activity by someone she follows (what put it in her feed)
    const shown = all.find((x) => !followed || followed.has(x.actor_uri)) ?? all[0];
    const original = all.find((x) => x.activity_type === "Create");
    const reposters = all
      .filter((x) => x.activity_type === "Announce" && (!followed || followed.has(x.actor_uri)))
      .filter((x, i, list) => list.findIndex((y) => y.actor_uri === x.actor_uri) === i)
      .map((x) => ({ uri: x.actor_uri, name: x.actor_name, handle: x.actor_handle }));
    out.push({
      ...shown,
      // the post's own copy is the one kept up to date (edits arrive on it)
      ...(original && original !== shown
        ? {
            content: original.content ?? shown.content,
            summary: original.summary ?? shown.summary,
            media_json: original.media_json ?? shown.media_json,
            kind: original.kind ?? shown.kind,
            warning: original.warning ?? shown.warning,
            article: original.article ?? shown.article,
            episode: original.episode ?? shown.episode,
            mentions: original.mentions ?? shown.mentions,
          }
        : {}),
      // the post's own row knows its thread and reply count best
      in_reply_to: shown.in_reply_to ?? original?.in_reply_to ?? null,
      replies: Math.max(...all.map((x) => x.replies ?? 0)),
      reposters,
    });
  }
  return out;
}

/**
 * Her feed: posts, not other people's conversations. A
 * newcomer who followed a starter pack met strangers answering each other.
 * What someone she follows writes to somebody else waits, `tucked`, under the
 * post it answers when that post is in the feed, and stays out when it isn't.
 * In plain sight: posts, reposts, a post its writer goes on with, and
 * everything in a group she's in. Answers to her are in Activity.
 *
 * `others`: rows from elsewhere to sort in among them (posts from blogs, lib/blogs).
 * `inGroup`: whether a post belongs to a group she takes part in (lib/joined-groups).
 */
export function listStreamThreaded(followed?: Set<string>, others: FollowingItem[] = [], inGroup: (objectUri: string) => boolean = () => false): StreamRow[] {
  // boosts of HER posts are Activity, not stream — drop them before threading,
  // or a reply to her post could nest under someone's boost of it
  // posts labelled with a language she doesn't read stay out (unlabelled ones always show)
  const reading = readLanguages();
  const arrived = new Map<string, FollowingItem>();
  const add = (list: FollowingItem[]) => list.forEach((r) => arrived.set(r.id, r));
  add(listFollowingRows());
  if (followed) add(rowsWhere(FEED_POSTS, [JSON.stringify([...followed])]));
  add(repliesUnder([...new Set([...arrived.values()].flatMap((r) => (r.object_uri ? [r.object_uri] : [])))]));
  const rows = collapseReposts(
    [
      ...[...arrived.values()].filter(
        (r) => !(r.activity_type === "Announce" && localPostIdOf(r.object_uri)) && readsLanguage(r.language ?? null, reading),
      ),
      ...myReplyRows(),
      ...others,
    ].sort((a, b) => (b.occurred_at ?? "").localeCompare(a.occurred_at ?? "")),
    followed,
  );
  const minePathRe = new RegExp("/posts/([a-f0-9]{1,12})$");
  const byObject = new Map<string, FollowingItem>();
  for (const r of rows) if (r.object_uri) byObject.set(r.object_uri, r);

  const isReplyToMine = (uri: string | null): boolean => {
    if (!uri) return false;
    const m = minePathRe.exec(uri);
    if (!m) return false;
    return Boolean(db.prepare("SELECT id FROM posts WHERE id = ?").get(m[1]));
  };

  const reposted = (r: FollowingItem) => r.activity_type === "Announce" || (r.reposters ?? []).length > 0;
  const writerOf = (r: FollowingItem) => (r.activity_type === "Announce" ? (r.origin?.uri ?? null) : r.actor_uri);
  const parentRow = db.prepare("SELECT actor_uri, in_reply_to FROM inbox_items WHERE object_uri = ? AND activity_type = 'Create' LIMIT 1");
  /** She goes on with her own post, all the way up: a thread by one person. */
  const goesOn = (r: FollowingItem): boolean => {
    const writer = writerOf(r);
    let up = r.in_reply_to ?? null;
    for (let step = 0; up && step < 50; step++) {
      const known = byObject.get(up);
      const parent = known ? { actor_uri: writerOf(known), in_reply_to: known.in_reply_to ?? null } : (parentRow.get(up) as { actor_uri: string; in_reply_to: string | null } | undefined);
      if (!parent || parent.actor_uri !== writer) return false;
      up = parent.in_reply_to;
    }
    return up == null;
  };
  type Place = "post" | "group" | "goes-on" | "reply";
  const places = new Map<string, Place>();
  const placeOf = (r: FollowingItem): Place => {
    let place = places.get(r.id);
    if (!place) {
      place = !r.in_reply_to ? "post" : r.object_uri && inGroup(r.object_uri) ? "group" : reposted(r) ? "post" : goesOn(r) ? "goes-on" : "reply";
      places.set(r.id, place);
    }
    return place;
  };

  const childrenOf = (parentUri: string): FollowingItem[] =>
    rows
      // a reply someone reposted is a card of its own
      .filter((r) => r.in_reply_to === parentUri && r.object_uri && placeOf(r) !== "post")
      .sort((a, b) => (a.occurred_at ?? a.id).localeCompare(b.occurred_at ?? b.id));

  const out: StreamRow[] = [];
  const seen = new Set<string>();
  const pushWithChildren = (item: FollowingItem, depth: 0 | 1 | 2, rootId: string) => {
    seen.add(item.id);
    out.push({ item, depth, unknownParent: false, replyingToMine: false, rootId, tucked: placeOf(item) === "reply" });
    for (const child of childrenOf(item.object_uri ?? "")) {
      if (seen.has(child.id)) continue;
      // past the depth cap replies stay flat at the last level, so none is left over to show twice
      pushWithChildren(child, Math.min(depth + 1, 2) as 1 | 2, rootId);
    }
  };

  // the top of a known thread: walk up while the parent is in the stream
  const rootOf = (r: FollowingItem): FollowingItem => {
    let node = r;
    const path = new Set<string>([node.id]);
    while (node.in_reply_to && placeOf(node) !== "post") {
      const parent = byObject.get(node.in_reply_to);
      if (!parent || path.has(parent.id)) break;
      path.add(parent.id);
      node = parent;
    }
    return node;
  };

  for (const r of rows) {
    if (seen.has(r.id)) continue;
    // to somebody else: it comes along, tucked, with the post it answers
    if (placeOf(r) === "reply") continue;
    const replyingToMine = isReplyToMine(r.in_reply_to ?? null);
    const root = rootOf(r);
    if (root !== r) {
      // a reply shows inside its thread, once: the whole conversation hangs
      // under its first post, never a second copy of the post above a reply
      if (!seen.has(root.id)) pushWithChildren(root, 0, root.id);
      continue;
    }
    // The stream is people she follows. Someone she doesn't follow only
    // appears as context inside a followed thread (pulled in above via a
    // parent/child) — never as a post of their own. Their replies and
    // mentions to her are Activity.
    if (followed && !followed.has(r.actor_uri)) continue;
    // a post with replies already in the stream brings them along
    if (childrenOf(r.object_uri ?? "").length > 0) {
      pushWithChildren(r, 0, r.id);
      continue;
    }
    out.push({
      item: r,
      depth: 0,
      unknownParent: Boolean(r.in_reply_to) && !replyingToMine,
      replyingToMine,
      rootId: r.id,
    });
    seen.add(r.id);
  }
  return out;
}

