"use server";

import { Create, Note, PUBLIC_COLLECTION } from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createPost, type Kind } from "@/lib/posts";
import { config } from "@/lib/config";
import { markInboxRead } from "@/lib/social";
import { followHandle, unfollowHandle } from "@/lib/follow";
import { federation } from "@/federation";

type NewMedia = { path: string; mime?: string; alt_text?: string; media_type?: string };

/** A Context for sending outside federation callbacks (server actions). */
function federationContext() {
  return federation.createContext(new Request(config.origin + "/"), undefined);
}

export async function createPostAction(formData: FormData) {
  const kind = String(formData.get("kind") ?? "note") as Kind;
  const body = String(formData.get("body") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  let media: NewMedia[] = [];
  try {
    media = JSON.parse(String(formData.get("media") ?? "[]"));
  } catch {
    // composer sends hand-built JSON; ignore anything odd in the spike
  }

  const hasContent = body.length > 0 || media.length > 0 || title.length > 0;
  if (!hasContent) redirect("/compose");

  // Stories stay local-first (brief §5); everything public federates.
  const publish = kind !== "story";
  const id = createPost({
    kind,
    body,
    title: title || undefined,
    url: url || undefined,
    media: kind === "story" ? [] : media,
  });

  if (publish) {
    try {
      const ctx = federationContext();
      const noteId = ctx.getObjectUri(Note, { id });
      const note = new Note({
        id: noteId,
        attribution: ctx.getActorUri(config.handle),
        content: title ? `<h2>${title}</h2><p>${escapeHtml(body)}</p>` : `<p>${escapeHtml(body)}</p>`,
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
      // Publishing must not fail because delivery did — the queue retries.
      console.error("outbox delivery failed:", error);
    }
  }

  revalidatePath("/");
  redirect("/");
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
