"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import type { IntroAnswer, IntroInput } from "@/lib/introduction-shape";
import { confirmIntroduction, deleteIntroduction, introduce, setIntroductions, showIntroduction } from "@/lib/introductions";
import { clientIp } from "@/lib/login-limit";

export async function introduceAction(input: IntroInput): Promise<IntroAnswer> {
  return introduce(input ?? { words: "" }, clientIp(await headers()));
}

export async function confirmIntroductionAction(token: string): Promise<boolean> {
  const done = await confirmIntroduction(String(token));
  if (done) revalidatePath("/activity");
  return done;
}

/* ---- hers ---- */

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

export async function setIntroductionsAction(on: boolean): Promise<void> {
  await gate();
  setIntroductions(on === true);
  revalidatePath("/", "layout");
}

export async function showIntroductionAction(id: string): Promise<void> {
  await gate();
  await showIntroduction(String(id));
  revalidatePath("/", "layout");
}

export async function deleteIntroductionAction(id: string): Promise<void> {
  await gate();
  deleteIntroduction(String(id));
  revalidatePath("/", "layout");
}
