/**
 * Editing her published text. The row is updated first, then an Update
 * carrying the whole object (now with `updated`) goes to her followers.
 * Mastodon and friends replace their copy and show "edited". If delivery
 * fails, the edit stays local and the post is marked failed, so the
 * existing Retry re-sends it.
 *
 * Text only: media, kind and link stay as published. Stories are
 * ephemeral and never federated, so they are not editable.
 */
import { PUBLIC_COLLECTION, Update, type Activity, type Object as APObject } from "@fedify/vocab";
import { config } from "@/lib/config";
import { getPost, updatePostText, updateDeliveryState, type Post } from "@/lib/posts";

export type EditDeps = {
  /** the post as an ActivityPub object (federation/buildPostObject) */
  buildObject: (post: Post) => Promise<APObject>;
  /** deliver to the post's audience: followers, plus the author a reply answers */
  deliver: (post: Post, activity: Activity) => Promise<void>;
  me: () => URL;
  followers: () => URL;
};

async function defaultDeps(): Promise<EditDeps> {
  const { federation, buildPostObject, sendToAudience } = await import("@/federation");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  return {
    buildObject: (post) => buildPostObject(ctx, post),
    deliver: (post, activity) => sendToAudience(ctx, post, activity),
    me: () => ctx.getActorUri(config.handle),
    followers: () => ctx.getFollowersUri(config.handle),
  };
}

export type EditResult =
  | { ok: true; delivered: boolean }
  | { ok: false; error: "unknown-post" | "not-editable" | "empty" | "unchanged" };

export function isEditable(post: Pick<Post, "kind" | "published_at">): boolean {
  return post.kind !== "story" && post.published_at != null;
}

/** The Update wrapping a post's current object; the id is unique per edit. */
export function updateActivityFor(
  object: APObject,
  editedAt: string | null,
  me: URL,
  followers: URL,
  /** the object's own cc (a reply also copies its author); defaults to followers */
  ccs: URL[] = [followers],
): Update {
  const stamp = (editedAt ?? new Date().toISOString()).replace(/[^0-9]/g, "");
  return new Update({
    id: new URL(`#update-${stamp}`, object.id ?? me),
    actor: me,
    // the object's own audience; an edit never widens a followers-only post
    tos: object.toIds.length > 0 ? object.toIds : [PUBLIC_COLLECTION],
    ccs,
    object,
  });
}

export async function editPost(
  id: string,
  input: { body: string; title?: string },
  deps?: EditDeps,
  now = new Date(),
): Promise<EditResult> {
  const post = getPost(id);
  if (!post) return { ok: false, error: "unknown-post" };
  if (!isEditable(post)) return { ok: false, error: "not-editable" };

  const body = input.body.trim();
  // only articles and episodes have an editable title; a blank title keeps the old one
  const title = post.kind === "article" || post.kind === "episode" ? input.title?.trim() || null : null;
  if (body === post.body && (title === null || title === post.title)) return { ok: false, error: "unchanged" };
  // same rule as composing: something has to remain
  if (!body && post.media.length === 0 && !(title ?? post.title) && !post.url) return { ok: false, error: "empty" };

  updatePostText(id, { body, title }, now);
  const edited = getPost(id)!;
  const d = deps ?? (await defaultDeps());
  try {
    const object = await d.buildObject(edited);
    await d.deliver(edited, updateActivityFor(object, edited.edited_at, d.me(), d.followers(), object.ccIds));
    updateDeliveryState(id, "ok");
    return { ok: true, delivered: true };
  } catch (e) {
    console.error("[edit] update delivery failed:", e);
    updateDeliveryState(id, "failed");
    return { ok: true, delivered: false };
  }
}
