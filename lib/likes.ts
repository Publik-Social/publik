/**
 * Outbound likes: she likes a post in her stream -> a signed Like to the
 * author's inbox; un-liking sends Undo(Like) embedding the original Like
 * (Mastodon matches the undo by the Like's id + actor). Only HER like
 * state is known — no remote like counts (calm, and nothing to fetch).
 *
 * Network calls are injectable so tests never federate anything.
 */
import { Like, Undo, isActor, type Activity, type Recipient } from "@fedify/vocab";
import { db, newId } from "@/db/client";
import { config } from "@/lib/config";

export type LikeDeps = {
  /** resolve the author actor (signed fetch) — null when it can't be found */
  resolveActor: (uri: string) => Promise<Recipient | null>;
  /** deliver an activity to that actor */
  send: (recipient: Recipient, activity: Activity) => Promise<void>;
  /** her actor URI */
  me: () => URL;
};

async function defaultDeps(): Promise<LikeDeps> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return {
    resolveActor: async (uri) => {
      const actor = await ctx.lookupObject(uri, { documentLoader });
      return isActor(actor) && actor.id != null ? actor : null;
    },
    send: async (recipient, activity) => ctx.sendActivity({ identifier: config.handle }, recipient, activity),
    me: () => ctx.getActorUri(config.handle),
  };
}

/**
 * Who wrote this post, from what we stored: the actor of its Create row,
 * else `attributedTo` of a boosted copy (a boost's actor is the booster,
 * not the author).
 */
export function authorOf(objectUri: string): string | null {
  const created = db
    .prepare("SELECT actor_uri FROM inbox_items WHERE activity_type = 'Create' AND object_uri = ? LIMIT 1")
    .get(objectUri) as { actor_uri: string } | undefined;
  if (created) return created.actor_uri;
  const boosted = db
    .prepare("SELECT object_json FROM inbox_items WHERE activity_type = 'Announce' AND object_uri = ? AND object_json IS NOT NULL LIMIT 1")
    .get(objectUri) as { object_json: string } | undefined;
  if (!boosted) return null;
  try {
    const attributed = (JSON.parse(boosted.object_json) as { attributedTo?: unknown }).attributedTo;
    const first = Array.isArray(attributed) ? attributed[0] : attributed;
    const uri = typeof first === "string" ? first : (first as { id?: unknown } | undefined)?.id;
    return typeof uri === "string" ? uri : null;
  } catch {
    return null;
  }
}

export function likedUris(): string[] {
  return (db.prepare("SELECT object_uri FROM likes_sent").all() as { object_uri: string }[]).map((r) => String(r.object_uri));
}

export type LikeResult = { ok: true; liked: boolean } | { ok: false; error: "unknown-post" | "no-author" | "send" };

export async function likePost(objectUri: string, deps?: LikeDeps): Promise<LikeResult> {
  if (db.prepare("SELECT 1 FROM likes_sent WHERE object_uri = ?").get(objectUri)) return { ok: true, liked: true };
  const authorUri = authorOf(objectUri);
  if (!authorUri) return { ok: false, error: "unknown-post" };
  const d = deps ?? (await defaultDeps());
  try {
    const author = await d.resolveActor(authorUri);
    if (!author?.id) return { ok: false, error: "no-author" };
    const me = d.me();
    const id = new URL(`#likes/${newId()}`, me);
    await d.send(author, new Like({ id, actor: me, object: new URL(objectUri), to: author.id }));
    db.prepare("INSERT OR IGNORE INTO likes_sent (object_uri, author_uri, activity_id) VALUES (?, ?, ?)").run(
      objectUri,
      authorUri,
      id.href,
    );
    return { ok: true, liked: true };
  } catch (e) {
    console.error("[like] send failed:", e);
    return { ok: false, error: "send" };
  }
}

export async function unlikePost(objectUri: string, deps?: LikeDeps): Promise<LikeResult> {
  const row = db.prepare("SELECT author_uri, activity_id FROM likes_sent WHERE object_uri = ?").get(objectUri) as
    | { author_uri: string; activity_id: string }
    | undefined;
  if (!row) return { ok: true, liked: false };
  const d = deps ?? (await defaultDeps());
  try {
    const author = await d.resolveActor(row.author_uri);
    if (author?.id) {
      const me = d.me();
      await d.send(
        author,
        new Undo({
          id: new URL(`#undo/${newId()}`, me),
          actor: me,
          object: new Like({ id: new URL(row.activity_id), actor: me, object: new URL(objectUri) }),
          to: author.id,
        }),
      );
    }
  } catch (e) {
    // like unfollow: locally dead either way; the remote count may lag
    console.error("[like] undo delivery failed:", e);
  }
  db.prepare("DELETE FROM likes_sent WHERE object_uri = ?").run(objectUri);
  return { ok: true, liked: false };
}
