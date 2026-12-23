"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { finishReminder, setReminders } from "@/lib/telling";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

export async function setRemindersAction(on: boolean): Promise<{ ok: boolean }> {
  await gate();
  setReminders(on);
  revalidatePath("/settings/import/tell");
  return { ok: true };
}

export async function finishReminderAction(step: number) {
  await gate();
  finishReminder(step);
  revalidatePath("/activity");
}
