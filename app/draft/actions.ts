"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { writeAsWriter, writeOnDraft, type CommentAnswer, type CommentInput } from "@/lib/comments";
import { siteOrigin } from "@/lib/email/config";
import { clientIp } from "@/lib/login-limit";
import { getProfile } from "@/lib/profile";
import { draftByToken, shareDraft, stopSharing } from "@/lib/shared-drafts";

export async function commentOnDraftAction(token: string, input: CommentInput): Promise<CommentAnswer> {
  const draft = draftByToken(token);
  if (!draft || draft.published_at) return "closed";
  const answer = (await isAuthed()) ? writeAsWriter(draft, input, getProfile().name, true) : writeOnDraft(draft, input, clientIp(await headers()));
  if (answer === "shown") revalidatePath(`/draft/${token}`);
  return answer;
}

/** The whole address, to copy. Null when it isn't a draft any more. */
export async function shareDraftAction(post: string): Promise<string | null> {
  if (!(await isAuthed())) redirect("/login");
  const href = shareDraft(String(post));
  return href && `${siteOrigin()}${href}`;
}

export async function stopSharingAction(post: string): Promise<void> {
  if (!(await isAuthed())) redirect("/login");
  stopSharing(String(post));
}
