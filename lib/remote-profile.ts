/**
 * Someone else's profile, shown in Publik's own layout: their actor
 * (name, avatar, header, bio, fields, counts) and the first page of their
 * outbox as stream rows. It is fetched with her signed document loader
 * (servers with authorized fetch answer that) and cached for a few minutes.
 *
 * Everything remote is untrusted. Text is stripped to plain text and only
 * http(s) URLs survive. Posts seen here are kept in remote_objects, so
 * like / boost / reply can find their author like a stream post.
 */
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { isPublicObject } from "@/lib/addressing";
import { episodeOf } from "@/lib/episode-note";
import { articleOf, deriveKind, type FollowingItem } from "@/lib/social";
import { bylineHolds, sameServer } from "@/lib/authorship";
import { warningOf } from "@/lib/sensitive";
import { stripHtml } from "@/lib/text";
import { mediaFromJson } from "@/lib/threading";
import { normalizeTarget, safeUrl } from "@/lib/people-href";
import { storiesCollectionOf } from "@/lib/remote-stories";
import { readPageCard, type PageCard } from "@/lib/page-card";
import { PAGE_CARD_PATH } from "@/lib/page-card-path";
import { conversationsUrl, readConversations, type GroupConversation } from "@/lib/group-conversations";

export type RemoteProfile = {
  actorUri: string;
  /** their profile page on their own server */
  url: string | null;
  handle: string;
  name: string;
  bio: string;
  avatar: string | null;
  header: string | null;
  fields: { name: string; value: string }[];
  followers: number | null;
  following: number | null;
  posts: number | null;
  joined: string | null;
  bot: boolean;
  /** a group (Lemmy community, Publik group, …): its boosts are its members' posts */
  group?: boolean;
  /** a Publik group's conversations with their replies, from its own server (lib/group-conversations) */
  conversations?: GroupConversation[] | null;
  /** they approve followers by hand */
  locked: boolean;
  /** they run Publik: their profile page is their own site, not "a server" */
  publik?: boolean;
  /** their followers / following collections, for the lists behind the counts */
  followersUri?: string | null;
  followingUri?: string | null;
  rows: FollowingItem[];
  /** the posts they pinned, in their order (absent in copies cached before 2026-12-21) */
  pinned?: FollowingItem[];
  /** another Publik's podcast, groups and the line above the name (lib/page-card); null from one that is older than 2026-12-23 */
  card?: PageCard | null;
  /** their newest essays, episodes, photos and videos that are older than the first page: for the tabs, not Everything */
  older?: FollowingItem[];
  fetchedAt: string;
};

/**
 * An account that is mostly pictures (a Pixelfed photographer): its profile
 * opens on the photo grid. Judged by its newest 20 posts of its own, not
 * reposts or pins, and only when there are enough to tell.
 */
export function mostlyPhotos(rows: FollowingItem[]): boolean {
  const own = rows.filter((r) => r.activity_type === "Create" && !r.pinned).slice(0, MAX_POSTS);
  return own.length >= 4 && own.filter((r) => r.kind === "photo").length / own.length >= 0.75;
}

export type ProfileDeps = {
  /** handle or URL -> actor URI (WebFinger for handles) */
  resolve: (input: string) => Promise<string | null>;
  /** fetch a JSON-LD document (signed) */
  load: (url: string) => Promise<unknown>;
};

async function defaultDeps(): Promise<ProfileDeps> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return {
    resolve: async (input) => (await ctx.lookupObject(input, { documentLoader }))?.id?.href ?? null,
    load: async (url) => (await documentLoader(url)).document,
  };
}

const MAX_POSTS = 20;
const MAX_PINNED = 5;
const FETCH_TIMEOUT_MS = 8000;
const CACHE_MS = 10 * 60_000;

/* ---------- tolerant readers for untrusted JSON ---------- */

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** a plain string, or the first value of a language map */
function text(v: unknown, map?: unknown): string | null {
  if (typeof v === "string") return v;
  if (isObj(map)) {
    const first = Object.values(map).find((x) => typeof x === "string");
    if (typeof first === "string") return first;
  }
  return null;
}

/** an id from a string or {id}, else null */
function idOf(v: unknown): string | null {
  if (typeof v === "string") return safeUrl(v);
  if (isObj(v)) return safeUrl(v.id);
  return null;
}

/** first usable URL of a string | Link | Image | array (icon, image, url) */
function urlOf(v: unknown): string | null {
  if (Array.isArray(v)) {
    for (const x of v) {
      const u = urlOf(x);
      if (u) return u;
    }
    return null;
  }
  if (typeof v === "string") return safeUrl(v);
  if (isObj(v)) return safeUrl(v.href) ?? urlOf(v.url);
  return null;
}

function withTimeout<T>(p: Promise<T>, ms = FETCH_TIMEOUT_MS): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

async function count(deps: ProfileDeps, collection: unknown): Promise<number | null> {
  try {
    const c = isObj(collection) ? collection : await withTimeout(deps.load(String(idOf(collection))));
    return isObj(c) && typeof c.totalItems === "number" ? c.totalItems : null;
  } catch {
    return null;
  }
}

/**
 * A post named in a list on `site`: the copy in the list when it is that
 * server's own, else the original from where the post lives. Null when it
 * can't be had, or names a writer from another server.
 */
async function postOf(deps: ProfileDeps, ref: unknown, site: string): Promise<Json | null> {
  const uri = idOf(ref);
  if (!uri) return null;
  const obj = isObj(ref) && sameServer(uri, site) ? ref : await withTimeout(deps.load(uri));
  return isObj(obj) && sameServer(idOf(obj.id), uri) && bylineHolds(obj, idOf(obj.id)) ? obj : null;
}

/** the items of an outbox's first page, whatever shape it arrives in */
async function firstPageItems(deps: ProfileDeps, outbox: Json): Promise<unknown[]> {
  const direct = outbox.orderedItems ?? outbox.items;
  if (Array.isArray(direct)) return direct;
  const first = outbox.first;
  const page = isObj(first) && (first.orderedItems || first.items) ? first : idOf(first) ? await withTimeout(deps.load(idOf(first)!)) : null;
  if (!isObj(page)) return [];
  const items = page.orderedItems ?? page.items;
  return Array.isArray(items) ? items : [];
}

function attributedTo(obj: Json): string | null {
  const a = obj.attributedTo;
  return idOf(Array.isArray(a) ? a[0] : a);
}

function toRow(
  obj: Json,
  owner: { actorUri: string; name: string; handle: string; avatar: string | null },
  activityType: "Create" | "Announce",
): FollowingItem | null {
  const objectUri = idOf(obj.id);
  if (!objectUri) return null;
  const json = JSON.stringify(obj);
  const media = mediaFromJson(json).filter((m) => safeUrl(m.url));
  const types = [String(obj.type ?? "")];
  const kind = media.some((m) => m.type === "video")
    ? "video"
    : media.some((m) => m.type === "audio")
      ? "episode"
    : deriveKind({ types, hasMedia: media.length > 0, summary: obj.summary != null && obj.summary !== "" });
  const content = text(obj.content, obj.contentMap);
  const summary = text(obj.summary, obj.summaryMap) ?? text(obj.name, obj.nameMap);
  return {
    id: `remote:${activityType}:${objectUri}`,
    activity_type: activityType,
    actor_uri: owner.actorUri,
    actor_name: owner.name,
    actor_avatar: owner.avatar,
    actor_handle: owner.handle,
    object_uri: objectUri,
    kind,
    summary: summary ? stripHtml(summary) : null,
    content: content ? stripHtml(content) : null,
    media_json: media.length ? JSON.stringify(media) : null,
    in_reply_to: idOf(obj.inReplyTo),
    is_mention: 0,
    direct: 0,
    occurred_at: typeof obj.published === "string" ? obj.published : null,
    read_at: null,
    boostable: isPublicObject(json),
    // an essay shows as a card, here as in the feed
    article: articleOf(json),
    episode: episodeOf(json),
    // kept with the row; the page leaves these out or folds them, as the feed does
    warning: warningOf(json, summary),
    // a boost on their profile is someone else's post: say whose (name and picture are filled in later)
    ...(activityType === "Announce"
      ? { origin: { uri: attributedTo(obj) ?? objectUri, name: null, handle: null, avatar: null } }
      : {}),
  };
}

export type ProfileResult = { ok: true; profile: RemoteProfile } | { ok: false; error: "not-found" | "unreachable" };

/** Fetch a profile now (no cache). */
export async function fetchRemoteProfile(input: string, deps?: ProfileDeps): Promise<ProfileResult> {
  const d = deps ?? (await defaultDeps());
  let actorUri: string | null;
  let actor: unknown;
  try {
    actorUri = await withTimeout(d.resolve(input));
    if (!actorUri) return { ok: false, error: "not-found" };
    actor = await withTimeout(d.load(actorUri));
  } catch (e) {
    console.error("[profile] fetch failed:", input, e);
    return { ok: false, error: "unreachable" };
  }
  if (!isObj(actor) || !idOf(actor.id) || typeof actor.inbox !== "string") return { ok: false, error: "not-found" };
  actorUri = idOf(actor.id)!;

  const host = new URL(actorUri).host;
  const username = text(actor.preferredUsername) ?? "unknown";
  const handle = `@${username}@${host}`;
  const name = stripHtml(text(actor.name, actor.nameMap) ?? "") || username;
  const avatar = urlOf(actor.icon);
  const owner = { actorUri, name, handle, avatar };

  const [followers, following, outbox, featured] = await Promise.all([
    count(d, actor.followers),
    count(d, actor.following),
    idOf(actor.outbox)
      ? withTimeout(d.load(idOf(actor.outbox)!)).catch(() => null)
      : Promise.resolve(isObj(actor.outbox) ? actor.outbox : null),
    idOf(actor.featured)
      ? withTimeout(d.load(idOf(actor.featured)!)).catch(() => null)
      : Promise.resolve(isObj(actor.featured) ? actor.featured : null),
  ]);

  // Publik advertises its stories collection; Mastodon & co. don't
  const publik = storiesCollectionOf(actor) != null;
  const site = new URL(actorUri).origin;
  // a Publik group: its threads, replies included (the group passes on only first posts)
  const talkUrl = actor.type === "Group" ? conversationsUrl(actorUri) : null;
  const talkLoad = talkUrl ? withTimeout(d.load(talkUrl)).then((raw) => readConversations(raw, actorUri), () => null) : null;
  const cardLoad = publik ? withTimeout(d.load(site + PAGE_CARD_PATH)).then((raw) => readPageCard(raw, site), () => null) : null;

  // newest page of public posts and boosts; replies stay on their server
  const rows: FollowingItem[] = [];
  const seen: { uri: string; author: string; json: string }[] = [];
  if (isObj(outbox)) {
    const items = (await firstPageItems(d, outbox).catch(() => [])).slice(0, MAX_POSTS);
    const resolved = await Promise.allSettled(
      items.map(async (item) => {
        if (!isObj(item)) return null;
        const type = item.type;
        if (type !== "Create" && type !== "Announce") return null;
        const obj = await postOf(d, item.object, site);
        if (type === "Create" && !bylineHolds(obj, idOf(obj?.id), owner.actorUri)) return null;
        if (!obj || !isPublicObject(JSON.stringify(type === "Create" ? obj : item))) return null;
        if (type === "Create" && obj.inReplyTo) return null;
        return { type, obj } as const;
      }),
    );
    for (const r of resolved) {
      if (r.status !== "fulfilled" || !r.value) continue;
      const row = toRow(r.value.obj, owner, r.value.type);
      if (!row) continue;
      rows.push(row);
      const author = attributedTo(r.value.obj) ?? (r.value.type === "Create" ? actorUri : null);
      if (author) seen.push({ uri: row.object_uri!, author, json: JSON.stringify(r.value.obj) });
    }
  }

  // their pinned posts: the featured collection holds the posts, or links to them
  const pinned: FollowingItem[] = [];
  if (isObj(featured)) {
    const items = (await firstPageItems(d, featured).catch(() => [])).slice(0, MAX_PINNED);
    const resolved = await Promise.allSettled(
      items.map(async (ref) => (isObj(ref) && ref.type !== "Link" ? ref : idOf(ref) ? await withTimeout(d.load(idOf(ref)!)) : null)),
    );
    for (const r of resolved) {
      if (r.status !== "fulfilled" || !isObj(r.value) || !isPublicObject(JSON.stringify(r.value))) continue;
      // only their own posts, from their own server: the collection is theirs to fill, the byline isn't
      const own = attributedTo(r.value) === actorUri && idOf(r.value.id) != null && new URL(idOf(r.value.id)!).host === host;
      const row = own ? toRow(r.value, owner, "Create") : null;
      if (!row) continue;
      pinned.push({ ...row, pinned: true });
      seen.push({ uri: row.object_uri!, author: actorUri, json: JSON.stringify(r.value) });
    }
  }

  // a tab reaches further back than the first page: fetch what its card names and the page didn't have
  const card = await cardLoad;
  const older: FollowingItem[] = [];
  if (card) {
    const have = new Set(seen.map((s) => s.uri));
    const resolved = await Promise.allSettled(card.newest.filter((u) => !have.has(u)).map((u) => withTimeout(d.load(u))));
    for (const r of resolved) {
      if (r.status !== "fulfilled" || !isObj(r.value) || !isPublicObject(JSON.stringify(r.value))) continue;
      const id = idOf(r.value.id);
      const own = attributedTo(r.value) === actorUri && id != null && new URL(id).origin === site;
      const row = own ? toRow(r.value, owner, "Create") : null;
      if (!row) continue;
      older.push(row);
      seen.push({ uri: row.object_uri!, author: actorUri, json: JSON.stringify(r.value) });
    }
  }

  const fetchedAt = new Date().toISOString();
  const profile: RemoteProfile = {
    actorUri,
    url: urlOf(actor.url),
    handle,
    name,
    bio: stripHtml(text(actor.summary, actor.summaryMap) ?? ""),
    avatar,
    header: urlOf(actor.image),
    fields: (Array.isArray(actor.attachment) ? actor.attachment : [])
      .filter((a): a is Json => isObj(a) && a.type === "PropertyValue")
      .map((a) => ({ name: stripHtml(text(a.name) ?? ""), value: stripHtml(text(a.value) ?? "") }))
      .filter((f) => f.name)
      .slice(0, 8),
    followers,
    following,
    posts: isObj(outbox) && typeof outbox.totalItems === "number" ? outbox.totalItems : null,
    joined: typeof actor.published === "string" ? actor.published : null,
    bot: actor.type === "Service" || actor.type === "Application",
    group: actor.type === "Group",
    conversations: talkLoad ? await talkLoad : null,
    locked: actor.manuallyApprovesFollowers === true,
    publik,
    followersUri: idOf(actor.followers),
    followingUri: idOf(actor.following),
    rows,
    pinned,
    card,
    older,
    fetchedAt,
  };

  db.prepare(
    `INSERT INTO remote_actors (actor_uri, handle, profile_json, fetched_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(actor_uri) DO UPDATE SET handle = excluded.handle, profile_json = excluded.profile_json, fetched_at = excluded.fetched_at`,
  ).run(actorUri, handle, JSON.stringify(profile), fetchedAt);
  const keep = db.prepare(
    `INSERT INTO remote_objects (object_uri, actor_uri, object_json, fetched_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(object_uri) DO UPDATE SET actor_uri = excluded.actor_uri, object_json = excluded.object_json, fetched_at = excluded.fetched_at`,
  );
  for (const s of seen) keep.run(s.uri, s.author, s.json, fetchedAt);
  return { ok: true, profile };
}

/** Cached profile when fresh, else fetch. */
export async function getRemoteProfile(
  raw: string,
  opts: { deps?: ProfileDeps; refresh?: boolean; now?: number } = {},
): Promise<ProfileResult | { ok: false; error: "invalid" }> {
  const target = normalizeTarget(raw);
  if (!target) return { ok: false, error: "invalid" };
  if (!opts.refresh) {
    const row = db
      .prepare("SELECT profile_json, fetched_at FROM remote_actors WHERE actor_uri = ? OR handle = ? COLLATE NOCASE")
      .get(target, target) as { profile_json: string; fetched_at: string } | undefined;
    if (row && (opts.now ?? Date.now()) - Date.parse(row.fetched_at) < CACHE_MS) {
      return { ok: true, profile: JSON.parse(row.profile_json) as RemoteProfile };
    }
  }
  return fetchRemoteProfile(target, opts.deps);
}
