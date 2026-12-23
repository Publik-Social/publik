/**
 * When someone she follows moves to another server, she follows them there.
 *
 * The old server says so with a Move. It only counts when both accounts
 * agree: the old one sent it (its signature is checked before we get here),
 * and the new one names the old one as its own (alsoKnownAs). Otherwise
 * anyone could point a stolen or made-up account at someone else.
 *
 * A Move can be missed (her Publik was down, or it arrived before Publik
 * understood it), so everyone she follows is also asked now and then
 * whether their account has moved.
 */
import { isActor, type Actor } from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { followHandle, unfollowHandle } from "@/lib/follow";
import { blockActor, isBlocked, muteActor } from "@/lib/muted";

const LOOKUP_MS = 20_000;
/** how often each person she follows is asked */
const ASK_EVERY_DAYS = 3;

/** An account, fetched fresh and signed; null when it can't be found or takes too long. */
export async function lookup(uri: string): Promise<Actor | null> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const found = await Promise.race([
      ctx.lookupObject(uri, { documentLoader }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), LOOKUP_MS);
      }),
    ]);
    return isActor(found) && found.id != null ? found : null;
  } finally {
    clearTimeout(timer);
  }
}

export const myActor = () => `${config.origin}/users/${config.handle}`;
const followed = (uri: string) => db.prepare("SELECT handle, name FROM following WHERE actor_uri = ?").get(uri) as { handle: string | null; name: string | null } | undefined;
const muted = (uri: string) => db.prepare("SELECT kind FROM muted_people WHERE actor_uri = ?").get(uri) as { kind: "mute" | "block" } | undefined;

/**
 * Follow (or keep muted, or blocked) at the new address. Throws when their
 * new server doesn't answer, so the Move is tried again; safe to repeat.
 */
export async function handleMove(oldUri: string, newUri: string): Promise<boolean> {
  if (oldUri === newUri || newUri === myActor()) return false;
  const was = followed(oldUri);
  const hidden = muted(oldUri);
  if (!was && !hidden) return false;
  const target = await lookup(newUri);
  if (!target) throw new Error(`[move] couldn't reach ${newUri}`);
  const uri = target.id!.href;
  if (uri === oldUri || uri === myActor()) return false;
  if (!target.aliasIds.some((a) => a.href === oldUri)) {
    console.warn(`[move] ${uri} doesn't say it was ${oldUri}; ignored`);
    return false;
  }
  const who = { handle: `@${target.preferredUsername?.toString() ?? "?"}@${new URL(uri).host}`, name: target.name?.toString() ?? was?.name ?? null };

  // what she decided about them holds at the new address too
  if (hidden && !muted(uri)) {
    if (hidden.kind === "block") await blockActor(uri, who);
    else muteActor(uri, who);
  }
  if (!was) return true;

  if (!isBlocked(uri) && !followed(uri)) {
    const result = await followHandle(uri);
    if (!result.ok) throw new Error(`[move] couldn't follow ${uri}: ${result.error}`);
  }
  // only now: if the new follow failed, the old one is still there to try from
  await unfollowHandle(oldUri);
  if (!isBlocked(uri)) recordMove(oldUri, uri, { ...who, was: was.handle });
  revalidatePath("/");
  revalidatePath("/following");
  revalidatePath("/activity");
  return true;
}

/** "Lea moved to @lea@new.example" in Activity: one row per old address. */
function recordMove(oldUri: string, newUri: string, who: { handle: string; name: string | null; was: string | null }): void {
  const avatar = db.prepare("SELECT actor_avatar AS a FROM inbox_items WHERE actor_uri = ? AND actor_avatar IS NOT NULL ORDER BY created_at DESC LIMIT 1").get(oldUri) as { a: string } | undefined;
  db.prepare(
    `INSERT INTO inbox_items (id, activity_type, actor_uri, actor_name, actor_avatar, actor_handle, content, occurred_at)
     VALUES (?, 'Move', ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
     ON CONFLICT(id) DO UPDATE SET actor_uri = excluded.actor_uri, actor_name = excluded.actor_name,
       actor_handle = excluded.actor_handle, occurred_at = excluded.occurred_at, read_at = NULL`,
  ).run(`Move:${oldUri}`, newUri, who.name, avatar?.a ?? null, who.handle, who.was);
}

/** Once a minute, one person: the one who was asked longest ago, if that is days ago. */
export async function askForMoves(): Promise<void> {
  const row = db
    .prepare(
      `SELECT actor_uri FROM following
        WHERE moved_asked_at IS NULL OR moved_asked_at < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?)
        ORDER BY moved_asked_at LIMIT 1`,
    )
    .get(`-${ASK_EVERY_DAYS} days`) as { actor_uri: string } | undefined;
  if (!row) return;
  // first, so a server that never answers doesn't hold up the others
  db.prepare("UPDATE following SET moved_asked_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE actor_uri = ?").run(row.actor_uri);
  try {
    const actor = await lookup(row.actor_uri);
    if (actor?.id?.href === row.actor_uri && actor.successorId) await handleMove(row.actor_uri, actor.successorId.href);
  } catch (error) {
    console.warn("[move] asking failed:", row.actor_uri, String(error).slice(0, 200));
  }
}
