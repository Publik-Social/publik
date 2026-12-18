"use server";

import { Create, PUBLIC_COLLECTION } from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { markInboxRead } from "@/lib/social";
import { followHandle, unfollowHandle } from "@/lib/follow";
import { publishPost } from "@/lib/publish";
import { federation, buildPostObject } from "@/federation";
import { getPost } from "@/lib/posts";

export async function createPostAction(formData: FormData) {
  const kind = String(formData.get("kind") ?? "note") as "note" | "photo" | "article" | "video" | "story";
  const body = String(formData.get("body") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  const media = parseMedia(formData);

  // No text-only stories — an ephemeral is an image or clip (decision 2026-12-18).
  if (kind === "story" && media.length === 0) redirect("/compose");
  if (body.length === 0 && media.length === 0 && title.length === 0) redirect("/compose");

  const { id } = await publishPost({ kind, body, title, url, media });
  if (kind !== "story") {
    await deliver(id);
  }
  revalidatePath("/");
  redirect("/");
}

function parseMedia(formData: FormData): { id: string; alt_text?: string }[] {
  try {
    const parsed = JSON.parse(String(formData.get("media") ?? "[]"));
    return Array.isArray(parsed) ? parsed.filter((m) => typeof m?.id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Outbox delivery for a just-published post: signed Create to followers via
 * the SQLite queue. The object is built exactly as the dispatcher serves it.
 * Publishing never fails because delivery did — the queue retries.
 */
async function deliver(postId: string) {
  try {
    const post = getPost(postId);
    if (!post || post.kind === "story" || post.published_at == null) return;
    const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
    const object = await buildPostObject(ctx, post);
    await ctx.sendActivity(
      { identifier: config.handle },
      "followers",
      new Create({
        id: new URL("#create", object.id ?? new URL("/", config.origin)),
        actor: ctx.getActorUri(config.handle),
        to: PUBLIC_COLLECTION,
        cc: ctx.getFollowersUri(config.handle),
        object,
      }),
      { preferSharedInbox: true },
    );
  } catch (error) {
    console.error("outbox delivery failed:", error);
  }
}

export async function followAction(formData: FormData) {
  const result = await followHandle(String(formData.get("handle") ?? ""));
  revalidatePath("/following");
  if (!result.ok) {
    redirect(`/following?error=${result.error}`);
  }
  redirect("/following");
}

export async function unfollowAction(formData: FormData) {
  await unfollowHandle(String(formData.get("actor_uri") ?? ""));
  revalidatePath("/following");
  redirect("/following");
}

export async function markInboxReadAction() {
  markInboxRead();
  revalidatePath("/inbox");
  revalidatePath("/following");
}
