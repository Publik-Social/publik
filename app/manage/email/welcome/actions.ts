"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { cleanWelcome, type Welcome } from "@/lib/email/welcome-shape";
import { saveWelcome } from "@/lib/email/welcome-text";

export async function saveWelcomeAction(raw: Welcome): Promise<{ ok: true; saved: Welcome } | { ok: false; error: "empty" }> {
  if (!(await isAuthed())) redirect("/login");
  const welcome = cleanWelcome(raw);
  if (welcome.on && !welcome.words && !welcome.essays.length) return { ok: false, error: "empty" };
  saveWelcome(welcome);
  revalidatePath("/manage/email", "layout");
  return { ok: true, saved: welcome };
}
