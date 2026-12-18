"use server";

import { Create, Follow, Note, PUBLIC_COLLECTION, Undo, isActor } from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, newId } from "@/db/client";
import { createPost, type Kind } from "@/lib/posts";
import { config } from "@/lib/config";
import { markInboxRead, removeFollowing } from "@/lib/social";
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
        published: new Date(),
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
  const raw = String(formData.get("handle") ?? "").trim();
  const handle = raw.replace(/^@+/, "").replace(/@+$/, "").replace(/^acct:/, "");
  if (!handle || !handle.includes("@")) redirect("/following");

  const ctx = federationContext();
  const actor = await ctx.lookupObject(handle.startsWith("@") ? handle : handle);
  if (!isActor(actor) || actor.id == null) redirect("/following?error=lookup");

  const followId = new URL(`#follow/${newId()}`, ctx.getActorUri(config.handle));
  await ctx.sendActivity(
    { identifier: config.handle },
    actor,
    new Follow({
      id: followId,
      actor: ctx.getActorUri(config.handle),
      object: actor.id,
    }),
    { immediate: false },
  );

  db.prepare(
    `INSERT INTO following (actor_uri, handle, name, state, follow_activity)
     VALUES (?, ?, ?, 'pending', ?)
     ON CONFLICT(actor_uri) DO UPDATE SET
       handle = excluded.handle,
       name = excluded.name,
       follow_activity = excluded.follow_activity`,
  ).run(
    actor.id.href,
    `@${actor.preferredUsername?.toString() ?? "?"}@${new URL(actor.id.href).host}`,
    actor.name?.toString() ?? null,
    followId.href,
  );
  revalidatePath("/following");
  redirect("/following");
}

export async function unfollowAction(formData: FormData) {
  const actorUri = String(formData.get("actor_uri") ?? "");
  if (!actorUri) redirect("/following");

  const row = db.prepare("SELECT follow_activity FROM following WHERE actor_uri = ?").get(actorUri) as
    | { follow_activity: string | null }
    | undefined;

  if (row?.follow_activity) {
    try {
      const ctx = federationContext();
      const remoteActor = await ctx.lookupObject(actorUri);
      if (isActor(remoteActor) && remoteActor.id != null) {
        await ctx.sendActivity(
          { identifier: config.handle },
          remoteActor,
          new Undo({
            id: new URL(`#undo/${newId()}`, ctx.getActorUri(config.handle)),
            actor: ctx.getActorUri(config.handle),
            object: new Follow({ id: new URL(row.follow_activity) }),
          }),
        );
      }
    } catch (error) {
      console.error("unfollow delivery failed:", error);
    }
  }
  removeFollowing(actorUri);
  revalidatePath("/following");
  redirect("/following");
}

export async function markInboxReadAction() {
  markInboxRead();
  revalidatePath("/inbox");
  revalidatePath("/following");
}
