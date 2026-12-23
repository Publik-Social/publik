import { Create, Delete, Object as APObject, PUBLIC_COLLECTION } from "@fedify/vocab";
import { buildPostObject, federation, sendToAudience } from "@/federation";
import { config } from "@/lib/config";
import { updateActivityFor } from "@/lib/edit";
import { getPost, updateDeliveryState, type Post } from "@/lib/posts";

/**
 * Outbox delivery for a just-published post: signed Create to followers via
 * the SQLite queue. The object is built exactly as the dispatcher serves it.
 * The post carries the resulting state — a failed delivery is visible (issue #7).
 */
export async function deliver(postId: string): Promise<"ok" | "failed" | "skipped"> {
  const post = getPost(postId);
  if (!post || post.kind === "story" || post.published_at == null) return "skipped";
  let state: "ok" | "failed" = "failed";
  try {
    const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
    const object = await buildPostObject(ctx, post);
    await sendToAudience(
      ctx,
      post,
      new Create({
        id: new URL("#create", object.id ?? new URL("/", config.origin)),
        actor: ctx.getActorUri(config.handle),
        // same audience as the object (public, or followers only)
        tos: object.toIds,
        ccs: object.ccIds,
        object,
      }),
    );
    // an edited post: servers that already hold it ignore the repeat Create
    // and take the text from the Update; new ones get both and end current
    if (post.edited_at) {
      await sendToAudience(
        ctx,
        post,
        updateActivityFor(object, post.edited_at, ctx.getActorUri(config.handle), ctx.getFollowersUri(config.handle), object.ccIds),
      );
    }
    state = "ok";
  } catch (error) {
    console.error("outbox delivery failed:", error);
  }
  updateDeliveryState(postId, state);
  return state;
}

/**
 * Tell every server that has a copy that a post or story is gone. Posts
 * and stories are both served at /posts/{id} (the APObject dispatcher),
 * so that is the id the Delete names. A story only ever went to her
 * followers, so its Delete does too, as does a followers-only post's.
 * Drafts never left, so there is nothing to send.
 */
export async function sendDelete(post: Post) {
  if (post.published_at == null) return;
  try {
    const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
    const objectUri = ctx.getObjectUri(APObject, { id: post.id });
    const toFollowers = post.kind === "story" || post.visibility === "private";
    await sendToAudience(
      ctx,
      post,
      new Delete({
        id: new URL("#delete", objectUri),
        actor: ctx.getActorUri(config.handle),
        tos: [toFollowers ? ctx.getFollowersUri(config.handle) : PUBLIC_COLLECTION],
        object: objectUri,
      }),
    );
  } catch (error) {
    console.error("delete delivery failed (continuing with local delete):", error);
  }
}

/** An Update with the post's current object, to the same audience. */
export async function deliverUpdate(postId: string): Promise<boolean> {
  const post = getPost(postId);
  if (!post || post.published_at == null) return false;
  try {
    const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
    const object = await buildPostObject(ctx, post);
    await sendToAudience(
      ctx,
      post,
      updateActivityFor(object, post.edited_at, ctx.getActorUri(config.handle), ctx.getFollowersUri(config.handle), object.ccIds),
    );
    return true;
  } catch (error) {
    console.error("[update] delivery failed:", error);
    return false;
  }
}
