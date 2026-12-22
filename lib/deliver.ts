import { Create } from "@fedify/vocab";
import { buildPostObject, federation, sendToAudience } from "@/federation";
import { config } from "@/lib/config";
import { updateActivityFor } from "@/lib/edit";
import { getPost, updateDeliveryState } from "@/lib/posts";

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
