"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { cancelImport, cleanHost, startImport, undoImport } from "@/lib/importing/imports";
import { parseVisibility } from "@/lib/privacy";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

export async function startImportAction(id: string, form: FormData) {
  await gate();
  const language = form.get("language");
  startImport(id, {
    visibility: parseVisibility(form.get("audience")) ?? "private",
    language: typeof language === "string" ? language : null,
    host: cleanHost(String(form.get("host") ?? "")),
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
