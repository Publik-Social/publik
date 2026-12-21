/**
 * Mute and block, from the ⋯ menu on a post.
 *
 * Mute is private: their posts, reposts of their posts, replies, stories
 * and activity stop showing, and they aren't told. What they send is still
 * kept, so unmuting brings it back.
 *
 * Block also tells their server (an ActivityPub Block, as Mastodon sends):
 * she stops following them, they stop following her, nothing more from
 * them is accepted, and her posts are no longer delivered to them.
 */
import { Block, Undo, isActor } from "@fedify/vocab";
import { db, newId } from "@/db/client";
import { config } from "@/lib/config";

export type MuteKind = "mute" | "block";
export type MutedPerson = {
  actor_uri: string;
  kind: MuteKind;
  handle: string | null;
  name: string | null;
  avatar: string | null;
  created_at: string;
};
export type Who = { handle?: string | null; name?: string | null; avatar?: string | null };

/** Everyone muted or blocked: the feed, stories and activity leave them out. */
export function hiddenActors(): Set<string> {
  return new Set(
    (db.prepare("SELECT actor_uri FROM muted_people").all() as { actor_uri: string }[]).map((r) => r.actor_uri),
  );
}

export function isBlocked(actorUri: string | null | undefined): boolean {
  if (!actorUri) return false;
  return Boolean(db.prepare("SELECT 1 FROM muted_people WHERE actor_uri = ? AND kind = 'block'").get(actorUri));
}

export function listMuted(): MutedPerson[] {
  return db
    .prepare("SELECT actor_uri, kind, handle, name, avatar, created_at FROM muted_people ORDER BY created_at DESC")
    .all()
    // node:sqlite rows have no prototype; client components only take plain objects
    .map((r) => ({ ...r })) as unknown as MutedPerson[];
}

/** Fill name and picture from what the feed already knows when the menu didn't send them. */
function whoOf(actorUri: string, who: Who): Required<Who> {
  const seen = db
    .prepare(
      `SELECT actor_name, actor_handle, actor_avatar FROM inbox_items WHERE actor_uri = ?
        ORDER BY (actor_avatar IS NOT NULL) DESC, created_at DESC LIMIT 1`,
    )
    .get(actorUri) as { actor_name: string | null; actor_handle: string | null; actor_avatar: string | null } | undefined;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const avatar = str(who.avatar, 2000);
  return {
    handle: str(who.handle, 320) ?? seen?.actor_handle ?? null,
    name: str(who.name, 200) ?? seen?.actor_name ?? null,
    avatar: (avatar && /^https?:\/\//.test(avatar) ? avatar : null) ?? seen?.actor_avatar ?? null,
  };
}

function save(actorUri: string, kind: MuteKind, who: Who, blockActivity: string | null = null): void {
  const w = whoOf(actorUri, who);
  db.prepare(
    `INSERT INTO muted_people (actor_uri, kind, handle, name, avatar, block_activity) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(actor_uri) DO UPDATE SET kind = excluded.kind, handle = excluded.handle, name = excluded.name,
       avatar = excluded.avatar, block_activity = COALESCE(excluded.block_activity, block_activity)`,
  ).run(actorUri, kind, w.handle, w.name, w.avatar, blockActivity);
}

export function muteActor(actorUri: string, who: Who = {}): void {
  // muting someone already blocked would quietly unblock them
  if (isBlocked(actorUri)) return;
  save(actorUri, "mute", who);
}

/** Unmute or unblock; an unblock also tells their server (Undo Block). */
export async function unmuteActor(actorUri: string): Promise<void> {
  const row = db.prepare("SELECT kind, block_activity FROM muted_people WHERE actor_uri = ?").get(actorUri) as
    | { kind: MuteKind; block_activity: string | null }
    | undefined;
  if (!row) return;
  db.prepare("DELETE FROM muted_people WHERE actor_uri = ?").run(actorUri);
  if (row.kind === "block" && row.block_activity) {
    const blockId = row.block_activity;
    await deliver(actorUri, (ctx, me) =>
      new Undo({
        id: new URL(`#undo/${newId()}`, me),
        actor: me,
        object: new Block({ id: new URL(blockId), actor: me, object: new URL(actorUri) }),
      }),
    ).catch((e) => console.error("[block] undo delivery failed:", String(e).slice(0, 200)));
  }
}

export async function blockActor(actorUri: string, who: Who = {}): Promise<void> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const me = ctx.getActorUri(config.handle);
  const blockId = new URL(`#block/${newId()}`, me).href;
  // locally first: whatever their server says, nothing of theirs shows or arrives
  save(actorUri, "block", who, blockId);
  // stop following them (sends the Undo Follow), and drop them as a follower or request
  const { unfollowHandle } = await import("@/lib/follow");
  if (db.prepare("SELECT 1 FROM following WHERE actor_uri = ?").get(actorUri)) await unfollowHandle(actorUri);
  db.prepare("DELETE FROM followers WHERE follower_uri = ?").run(actorUri);
  db.prepare("DELETE FROM follow_requests WHERE actor_uri = ?").run(actorUri);
  await deliver(actorUri, (_ctx, m) => new Block({ id: new URL(blockId), actor: m, object: new URL(actorUri) })).catch((e) =>
    console.error("[block] delivery failed:", String(e).slice(0, 200)),
  );
}

async function deliver(
  actorUri: string,
  make: (ctx: unknown, me: URL) => Block | Undo,
): Promise<void> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  const actor = await ctx.lookupObject(actorUri, { documentLoader });
  if (!isActor(actor) || actor.id == null) return;
  await ctx.sendActivity({ identifier: config.handle }, actor, make(ctx, ctx.getActorUri(config.handle)));
}

