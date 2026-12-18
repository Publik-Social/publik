"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createPost, type Kind } from "@/lib/posts";

type NewMedia = { path: string; mime?: string; alt_text?: string; media_type?: string };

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

  createPost({
    kind,
    body,
    title: title || undefined,
    url: url || undefined,
    media,
  });
  revalidatePath("/");
  redirect("/");
}
