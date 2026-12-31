/**
 * Shared plumbing for her outbound interactions (likes, boosts): resolve a
 * post's author from what we stored, sign + send. Network calls go through
 * injectable deps so tests never federate anything.
 */
import { isActor, type Activity, type Recipient } from "@fedify/vocab";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { isPublicObject } from "@/lib/addressing";

export type InteractionDeps = {
  /** resolve an actor (signed fetch) — null when it can't be found */
  resolveActor: (uri: string) => Promise<Recipient | null>;
  /** deliver to one actor, or to all her followers (shared inboxes) */
  send: (recipient: Recipient | "followers", activity: Activity) => Promise<void>;
  /** her actor URI */
  me: () => URL;
  /** her followers collection URI */
  followers: () => URL;
};

export async function defaultDeps(): Promise<InteractionDeps> {
  const { federation } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return {
    resolveActor: async (uri) => {
      const actor = await ctx.lookupObject(uri, { documentLoader });
      return isActor(actor) && actor.id != null ? actor : null;
    },
    send: async (recipient, activity) =>
      recipient === "followers"
        ? ctx.sendActivity({ identifier: config.handle }, "followers", activity, { preferSharedInbox: true })
        : ctx.sendActivity({ identifier: config.handle }, recipient, activity),
    me: () => ctx.getActorUri(config.handle),
    followers: () => ctx.getFollowersUri(config.handle),
  };
}

/** The stored copy of a post: its Create row, else a boosted copy (Announce), else one seen on a remote profile, else a followed person's story. */
export function storedObjectJson(objectUri: string): { actor: string | null; json: string | null } | null {
  const created = db
    .prepare("SELECT actor_uri, object_json FROM inbox_items WHERE activity_type = 'Create' AND object_uri = ? LIMIT 1")
    .get(objectUri) as { actor_uri: string; object_json: string | null } | undefined;
  if (created) return { actor: created.actor_uri, json: created.object_json };
  const boosted = db
    .prepare("SELECT object_json FROM inbox_items WHERE activity_type = 'Announce' AND object_uri = ? AND object_json IS NOT NULL LIMIT 1")
    .get(objectUri) as { object_json: string } | undefined;
  if (boosted) return { actor: null, json: boosted.object_json };
  const remote = db
    .prepare("SELECT actor_uri, object_json FROM remote_objects WHERE object_uri = ?")
    .get(objectUri) as { actor_uri: string; object_json: string } | undefined;
  if (remote) return { actor: remote.actor_uri, json: remote.object_json };
  // a story from someone she follows (never in the stream; only loved, never boosted)
  const story = db.prepare("SELECT actor_uri FROM remote_stories WHERE object_uri = ?").get(objectUri) as
    | { actor_uri: string }
    | undefined;
  return story ? { actor: story.actor_uri, json: null } : null;
}

/**
 * Who wrote this post: the actor of its Create row, else `attributedTo`
 * of a boosted copy (a boost's actor is the booster, not the author).
 */
export function authorOf(objectUri: string): string | null {
  const stored = storedObjectJson(objectUri);
  if (!stored) return null;
  if (stored.actor) return stored.actor;
  try {
    const attributed = (JSON.parse(stored.json ?? "{}") as { attributedTo?: unknown }).attributedTo;
    const first = Array.isArray(attributed) ? attributed[0] : attributed;
    const uri = typeof first === "string" ? first : (first as { id?: unknown } | undefined)?.id;
    return typeof uri === "string" ? uri : null;
  } catch {
    return null;
  }
}

/** Only public posts may be boosted — a followers-only post stays with its audience. */
export function isPublicPost(objectUri: string): boolean {
  return isPublicObject(storedObjectJson(objectUri)?.json);
}
