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
import { bylineHolds } from "@/lib/authorship";
import { groupPostsForObject } from "@/lib/groups";
import { groupOfPost, myGroup } from "@/lib/joined-groups";
import { createPost } from "@/lib/posts";
import type { Visibility } from "@/lib/privacy";

export const REPLY_MAX = 5000;

export type ReplyDeps = {
  /** "@user@host" for an actor URI, or null when it can't be found */
  lookupHandle: (actorUri: string) => Promise<string | null>;
  /** a post that never reached her, from its own server (JSON-LD), or null */
  fetchPost?: (objectUri: string) => Promise<string | null>;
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
    fetchPost: async (uri) => {
      const post = await ctx.lookupObject(uri, { documentLoader });
      return post?.id?.href === uri ? JSON.stringify(await post.toJsonLd()) : null;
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

/**
 * On a group's page she can answer a reply that never reached her: the group
 * shows it, but passes on first posts only. Ask its writer's server for it,
 * and keep it with the other posts seen on pages.
 */
async function fetchAuthor(objectUri: string, deps: ReplyDeps): Promise<string | null> {
  const json = await deps.fetchPost?.(objectUri);
  if (!json) return null;
  const by = (JSON.parse(json) as { attributedTo?: unknown }).attributedTo;
  const first = Array.isArray(by) ? by[0] : by;
  const actorUri = typeof first === "string" ? first : ((first as { id?: string } | undefined)?.id ?? null);
  if (!actorUri || !bylineHolds(json, objectUri, actorUri)) return null;
  db.prepare("INSERT OR IGNORE INTO remote_objects (object_uri, actor_uri, object_json, fetched_at) VALUES (?, ?, ?, ?)").run(
    objectUri,
    actorUri,
    json,
    new Date().toISOString(),
  );
  return actorUri;
}

export type PrepareReplyResult =
  | { ok: true; postId: string; handle: string }
  | { ok: false; error: "empty" | "too-long" | "unknown-post" | "no-author" | "left-group" };

/**
 * Validate and store the reply (not yet delivered). `groupUri` is the group
 * the reply box said it goes to; without it the group is worked out here.
 */
export async function prepareReply(objectUri: string, text: string, deps?: ReplyDeps, visibility?: Visibility, groupUri?: string | null): Promise<PrepareReplyResult> {
  const body = text.trim();
  if (!body) return { ok: false, error: "empty" };
  if (body.length > REPLY_MAX) return { ok: false, error: "too-long" };
  // the box promised this group: never send it anywhere wider instead
  const said = myGroup(groupUri);
  if (groupUri && !said) return { ok: false, error: "left-group" };
  // a member's post in a group she runs may be kept with the group alone
  const inOwnGroup = groupPostsForObject(objectUri).find((p) => p.state === "shared");
  let actorUri = authorOf(objectUri) ?? inOwnGroup?.actor_uri ?? null;
  if (!actorUri) {
    try {
      actorUri = await fetchAuthor(objectUri, deps ?? (await defaultDeps()));
    } catch (e) {
      console.error("[reply] fetching the post failed:", e);
    }
  }
  if (!actorUri) return { ok: false, error: "unknown-post" };

  let handle = storedHandle(actorUri) ?? (inOwnGroup?.actor_uri === actorUri ? inOwnGroup.actor_handle : null);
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
  const group = said ?? groupOfPost(objectUri);
  const toGroup = group && (group.private || visibility !== "private") ? group : null;
  const postId = createPost({ kind: "note", body, visibility, replyTo: { objectUri, actorUri, handle }, toGroup });
  return { ok: true, postId, handle };
}
