/**
 * Replying to a post in her stream. The reply is an ordinary note of hers
 * (on her profile, editable, deletable) that remembers what it answers:
 * the parent post, its author and their @handle. Delivery is the normal
 * post path (Create to followers + the author, see sendToAudience).
 *
 * The author's handle comes from what the stream already stored, with a
 * network lookup only as a fallback (injectable, so tests stay offline).
 */
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { authorOf } from "@/lib/interactions";
import { groupOfPost } from "@/lib/joined-groups";
import { createPost } from "@/lib/posts";
import type { Visibility } from "@/lib/privacy";

export const REPLY_MAX = 5000;

export type ReplyDeps = {
  /** "@user@host" for an actor URI, or null when it can't be found */
  lookupHandle: (actorUri: string) => Promise<string | null>;
};

async function defaultDeps(): Promise<ReplyDeps> {
  const { federation } = await import("@/federation");
  const { isActor } = await import("@fedify/vocab");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return {
    lookupHandle: async (uri) => {
      const actor = await ctx.lookupObject(uri, { documentLoader });
      if (!isActor(actor) || !actor.preferredUsername || !actor.id) return null;
      return `@${actor.preferredUsername}@${actor.id.host}`;
    },
  };
}

function storedHandle(actorUri: string): string | null {
  const row = db
    .prepare("SELECT actor_handle FROM inbox_items WHERE actor_uri = ? AND actor_handle LIKE '@%@%' ORDER BY created_at DESC LIMIT 1")
    .get(actorUri) as { actor_handle: string } | undefined;
  if (row) return String(row.actor_handle);
  const seen = db.prepare("SELECT handle FROM remote_actors WHERE actor_uri = ? AND handle IS NOT NULL").get(actorUri) as
    | { handle: string }
    | undefined;
  return seen ? String(seen.handle) : null;
}

export type PrepareReplyResult =
  | { ok: true; postId: string; handle: string }
  | { ok: false; error: "empty" | "too-long" | "unknown-post" | "no-author" };

/** Validate and store the reply (not yet delivered). */
export async function prepareReply(objectUri: string, text: string, deps?: ReplyDeps, visibility?: Visibility): Promise<PrepareReplyResult> {
  const body = text.trim();
  if (!body) return { ok: false, error: "empty" };
  if (body.length > REPLY_MAX) return { ok: false, error: "too-long" };
  const actorUri = authorOf(objectUri);
  if (!actorUri) return { ok: false, error: "unknown-post" };

  let handle = storedHandle(actorUri);
  if (!handle) {
    try {
      handle = await (deps ?? (await defaultDeps())).lookupHandle(actorUri);
    } catch (e) {
      console.error("[reply] author lookup failed:", e);
    }
  }
  if (!handle) return { ok: false, error: "no-author" };

  // a thread in a group she joined: the reply goes back through the group,
  // so its members see it (and it is public, as group posts are)
  // (a members-only group's thread: the reply goes to the group alone, privately)
  const group = groupOfPost(objectUri);
  const toGroup = group && (group.private || visibility !== "private") ? group : null;
  const postId = createPost({ kind: "note", body, visibility, replyTo: { objectUri, actorUri, handle }, toGroup });
  return { ok: true, postId, handle };
}
