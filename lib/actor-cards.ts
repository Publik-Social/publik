/**
 * Profile pictures for people who turn up in her feed without being
 * followed: the writer of a post someone she follows reposted, or a person
 * answering in a thread. Their posts often reach her without a picture
 * (a repost carries only the post, not its writer's profile), so the feed
 * showed initials. The feed fills what it already knows at render time and
 * looks up the rest once the page is sent, so the next visit has them.
 */
import { db } from "@/db/client";
import { config } from "@/lib/config";
import type { StreamRow } from "@/lib/social";

/** A miss is tried again after an hour; a server that's down shouldn't be asked on every page view. */
const RETRY_MS = 60 * 60 * 1000;
/** Lookups per page view, so a feed full of strangers never holds the server up. */
const PER_VISIT = 12;

type Card = { avatar: string | null; name: string | null; handle: string | null };

/** Every picture already known locally, per actor: their posts, followers, fetched profiles. */
function knownAvatar(actorUri: string): string | null {
  const fromInbox = db
    .prepare("SELECT actor_avatar FROM inbox_items WHERE actor_uri = ? AND actor_avatar IS NOT NULL ORDER BY created_at DESC LIMIT 1")
    .get(actorUri) as { actor_avatar: string } | undefined;
  if (fromInbox) return fromInbox.actor_avatar;
  const card = db.prepare("SELECT avatar FROM actor_cards WHERE actor_uri = ? AND avatar IS NOT NULL").get(actorUri) as
    | { avatar: string }
    | undefined;
  if (card) return card.avatar;
  const follower = db.prepare("SELECT avatar FROM followers WHERE follower_uri = ? AND avatar IS NOT NULL").get(actorUri) as
    | { avatar: string }
    | undefined;
  if (follower) return follower.avatar;
  const profile = db.prepare("SELECT profile_json FROM remote_actors WHERE actor_uri = ?").get(actorUri) as
    | { profile_json: string }
    | undefined;
  if (profile) {
    try {
      const avatar = (JSON.parse(profile.profile_json) as { avatar?: unknown }).avatar;
      if (typeof avatar === "string") return avatar;
    } catch {}
  }
  return null;
}

/**
 * "@mo@hachyderm.io" from a profile address like https://hachyderm.io/users/mo
 * (Mastodon, GoToSocial, Pixelfed), or from a post address under it. Only a
 * stand-in while their profile can't be fetched: better than "?".
 */
export function handleFromUri(uri: string): string | null {
  try {
    const u = new URL(uri);
    const m = /^\/(?:users|u|profile|accounts)\/([A-Za-z0-9_.-]+)|^\/@([A-Za-z0-9_.-]+)/.exec(u.pathname);
    const name = m?.[1] ?? m?.[2];
    return name ? `@${name}@${u.host}` : null;
  } catch {
    return null;
  }
}

let repaired = false;

/**
 * Once per server start: posts fetched as the start of a thread were filed
 * under the post's own address when their writer's profile couldn't be
 * fetched (lib/threading backfillParent, before 2026-12-22). Such a row can
 * never get a name or picture; file it under the writer the post names.
 */
export function repairSelfAuthored(): number {
  if (repaired) return 0;
  repaired = true;
  const rows = db
    .prepare("SELECT id, object_json FROM inbox_items WHERE activity_type = 'Create' AND actor_uri = object_uri AND object_json IS NOT NULL")
    .all() as { id: string; object_json: string }[];
  const fix = db.prepare("UPDATE inbox_items SET actor_uri = ?, actor_name = NULL, actor_handle = NULL, actor_avatar = NULL WHERE id = ?");
  let fixed = 0;
  for (const r of rows) {
    try {
      const a = (JSON.parse(r.object_json) as { attributedTo?: unknown }).attributedTo;
      const first = Array.isArray(a) ? a[0] : a;
      const uri = typeof first === "string" ? first : first && typeof first === "object" ? (first as { id?: unknown }).id : null;
      if (typeof uri === "string" && /^https?:\/\//.test(uri)) {
        fix.run(uri, r.id);
        fixed++;
      }
    } catch {}
  }
  return fixed;
}

/**
 * The stream with every picture that's known filled in (post writers and
 * repost originals), plus the people still without one, to look up later.
 */
export function withAvatars(rows: StreamRow[]): { rows: StreamRow[]; missing: string[] } {
  const memo = new Map<string, string | null>();
  const lookup = (uri: string) => {
    if (!memo.has(uri)) memo.set(uri, knownAvatar(uri));
    return memo.get(uri) ?? null;
  };
  const missing = new Set<string>();
  const out = rows.map((row) => {
    const item = { ...row.item };
    if ((!item.actor_avatar || !item.actor_handle) && !item.mine && /^https?:\/\//.test(item.actor_uri)) {
      // a post that arrived without its writer's profile (their server didn't answer then):
      // picture, name and address from what's known, the rest looked up after the page
      const known = knownPerson(item.actor_uri);
      item.actor_avatar = item.actor_avatar ?? known.avatar;
      item.actor_name = item.actor_name ?? known.name;
      item.actor_handle = item.actor_handle ?? known.handle;
      if (!item.actor_avatar || !item.actor_handle) missing.add(item.actor_uri);
      // still nameless: their address names them, which reads better than "?"
      if (!item.actor_name && !item.actor_handle) item.actor_handle = handleFromUri(item.actor_uri);
    }
    if (item.origin && (!item.origin.avatar || !item.origin.name || !item.origin.handle)) {
      // a repost's writer: picture, and name and address when the repost didn't carry them
      const card = knownPerson(item.origin.uri);
      const avatar = item.origin.avatar ?? lookup(item.origin.uri);
      item.origin = {
        ...item.origin,
        avatar,
        name: item.origin.name ?? card?.name ?? null,
        handle: item.origin.handle ?? card?.handle ?? null,
      };
      if (!item.origin.name && !item.origin.handle) item.origin.handle = handleFromUri(item.origin.uri);
      if (!avatar || !item.origin.handle) missing.add(item.origin.uri);
    }
    return { ...row, item };
  });
  return { rows: out, missing: [...missing] };
}

/**
 * Name, address and picture for anyone, from whatever is known locally:
 * fetched cards, opened profiles, followers, people she follows.
 */
export function knownPerson(actorUri: string): Card {
  const card = db.prepare("SELECT name, handle FROM actor_cards WHERE actor_uri = ?").get(actorUri) as
    | { name: string | null; handle: string | null }
    | undefined;
  const follower = db.prepare("SELECT name, handle FROM followers WHERE follower_uri = ?").get(actorUri) as
    | { name: string | null; handle: string | null }
    | undefined;
  const followed = db.prepare("SELECT name, handle FROM following WHERE actor_uri = ?").get(actorUri) as
    | { name: string | null; handle: string | null }
    | undefined;
  let profile: { name?: unknown; handle?: unknown } = {};
  const row = db.prepare("SELECT profile_json FROM remote_actors WHERE actor_uri = ?").get(actorUri) as
    | { profile_json: string }
    | undefined;
  try {
    if (row) profile = JSON.parse(row.profile_json);
  } catch {}
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    avatar: knownAvatar(actorUri),
    name: card?.name ?? followed?.name ?? follower?.name ?? str(profile.name),
    handle: card?.handle ?? followed?.handle ?? follower?.handle ?? str(profile.handle),
  };
}

export type CardLookup = (actorUri: string) => Promise<Card | null>;

async function defaultLookup(): Promise<CardLookup> {
  const { federation } = await import("@/federation");
  const { avatarFromActor } = await import("@/lib/threading");
  const { isActor } = await import("@fedify/vocab");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  // signed: servers like mastodon.social only show profiles to signed requests
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return async (actorUri) => {
    const actor = await ctx.lookupObject(actorUri, { documentLoader });
    if (!isActor(actor) || actor.id == null) return null;
    return {
      avatar: await avatarFromActor(ctx, actor).catch(() => null),
      name: actor.name?.toString() ?? null,
      handle: `@${actor.preferredUsername?.toString() ?? "?"}@${new URL(actor.id.href).host}`,
    };
  };
}

/**
 * Look up the people in `uris` whose picture or address isn't known (skipping anyone
 * tried in the last day), keep it, and give their stored posts the picture.
 * Runs after a page is sent, or when a repost arrives.
 */
export async function fetchActorCards(uris: string[], lookup?: CardLookup, now = Date.now()): Promise<number> {
  const tried = db.prepare("SELECT fetched_at FROM actor_cards WHERE actor_uri = ?");
  const due = uris
    .filter((uri) => {
      if (!/^https?:\/\//.test(uri)) return false;
      const known = knownPerson(uri);
      return !known.avatar || !known.handle;
    })
    .filter((uri) => {
      const row = tried.get(uri) as { fetched_at: string } | undefined;
      return !row || now - Date.parse(row.fetched_at) > RETRY_MS;
    })
    .slice(0, PER_VISIT);
  if (due.length === 0) return 0;
  const find = lookup ?? (await defaultLookup());
  const save = db.prepare(
    `INSERT INTO actor_cards (actor_uri, handle, name, avatar, fetched_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(actor_uri) DO UPDATE SET handle = COALESCE(excluded.handle, handle), name = COALESCE(excluded.name, name),
       avatar = COALESCE(excluded.avatar, avatar), fetched_at = excluded.fetched_at`,
  );
  const fill = db.prepare("UPDATE inbox_items SET actor_avatar = ? WHERE actor_uri = ? AND actor_avatar IS NULL");
  const fillName = db.prepare(
    `UPDATE inbox_items SET actor_name = COALESCE(actor_name, ?), actor_handle = COALESCE(actor_handle, ?)
      WHERE actor_uri = ? AND (actor_name IS NULL OR actor_handle IS NULL)`,
  );
  let found = 0;
  // a few at a time: one slow server doesn't hold up the rest
  for (let i = 0; i < due.length; i += 4) {
    await Promise.all(
      due.slice(i, i + 4).map(async (uri) => {
        let card: Card | null = null;
        try {
          card = await find(uri);
        } catch (error) {
          console.error("[actor-cards] lookup failed:", uri, String(error).slice(0, 200));
        }
        save.run(uri, card?.handle ?? null, card?.name ?? null, card?.avatar ?? null, new Date(now).toISOString());
        if (card?.handle) fillName.run(card.name, card.handle, uri);
        if (card?.avatar) {
          fill.run(card.avatar, uri);
          found++;
        }
      }),
    );
  }
  return found;
}
