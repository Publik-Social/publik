"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { cleanSite } from "@/lib/importing/ghost";
import { cancelImport, cleanHost, getImport, needsSite, startImport, undoImport } from "@/lib/importing/imports";
import { siteAnswers } from "@/lib/importing/pictures";
import { parseVisibility } from "@/lib/privacy";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

export async function startImportAction(id: string, form: FormData) {
  await gate();
  const language = form.get("language");
  const typed = String(form.get("host") ?? "");
  const row = getImport(id);
  const ghost = row?.source === "ghost";
  const host = ghost ? cleanSite(typed) : cleanHost(typed);
  // a wrong address would leave every essay without its pictures
  const needed = ghost && needsSite(row.summary);
  if (ghost && row.state === "checked" && (needed || typed.trim()) && !(host && (!needed || (await siteAnswers(host))))) redirect(`/settings/import?id=${id}&error=site`);
  startImport(id, {
    visibility: parseVisibility(form.get("audience")) ?? "private",
    language: typeof language === "string" ? language : null,
    host,
    hidden: form.get("hidden") === "on",
  });
  redirect(`/settings/import?id=${id}`);
}

export async function cancelImportAction(id: string) {
  await gate();
  await cancelImport(id);
  redirect("/settings/import");
}

export async function undoImportAction(id: string) {
  await gate();
  await undoImport(id);
  revalidatePath("/");
  redirect(`/settings/import?id=${id}`);
}
