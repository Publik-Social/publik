"use server";

import { Create, Note, PUBLIC_COLLECTION } from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { markInboxRead } from "@/lib/social";
import { followHandle, unfollowHandle } from "@/lib/follow";
import { publishPost } from "@/lib/publish";
import { federation } from "@/federation";

export async function createPostAction(formData: FormData) {
  const kind = String(formData.get("kind") ?? "note") as "note" | "photo" | "article" | "video" | "story";
  const body = String(formData.get("body") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  const media = parseMedia(formData);

  if (body.length === 0 && media.length === 0 && title.length === 0) redirect("/compose");

  const { id } = await publishPost({ kind, body, title, url, media });
  if (kind !== "story") {
    await deliver(id, body);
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
 * the SQLite queue. Publishing never fails because delivery did — the queue
 * retries.
 */
async function deliver(postId: string, body: string) {
  try {
    const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
    const noteId = ctx.getObjectUri(Note, { id: postId });
    const note = new Note({
      id: noteId,
      attribution: ctx.getActorUri(config.handle),
      content: `<p>${escapeHtml(body)}</p>`,
      to: PUBLIC_COLLECTION,
      cc: ctx.getFollowersUri(config.handle),
      published: Temporal.Now.instant(),
    });
    await ctx.sendActivity(
      { identifier: config.handle },
      "followers",
      new Create({
        id: new URL("#create", noteId),
        actor: ctx.getActorUri(config.handle),
        to: PUBLIC_COLLECTION,
        cc: ctx.getFollowersUri(config.handle),
        object: note,
      }),
      { preferSharedInbox: true },
    );
  } catch (error) {
    console.error("outbox delivery failed:", error);
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");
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
