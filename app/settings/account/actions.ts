"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { cleanEmail } from "@/lib/email/address";
import { canEmailUpdates, startUpdateEmails, stopUpdateEmails } from "@/lib/update-email";
import { updateLater } from "@/lib/version";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

/** Later, on the new version in Activity. */
export async function updateLaterAction() {
  await gate();
  updateLater();
  revalidatePath("/", "layout");
}

export type UpdateEmailResult = "ok" | "to" | "failed";

export async function startUpdateEmailsAction(address: string): Promise<UpdateEmailResult> {
  await gate();
  const to = cleanEmail(String(address));
  if (!to) return "to";
  if (!canEmailUpdates()) return "failed";
  const result = await startUpdateEmails(to);
  if (!result.ok) {
    console.error("[update] first email not sent:", result.detail);
    return "failed";
  }
  revalidatePath("/settings/account");
  return "ok";
}

export async function stopUpdateEmailsAction(): Promise<void> {
  await gate();
  stopUpdateEmails();
  revalidatePath("/settings/account");
}
