"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { deleteSeries, saveSeries } from "@/lib/series";
import { cleanSeries, type SeriesForm } from "@/lib/series-shape";

export async function saveSeriesAction(id: string | null, raw: SeriesForm): Promise<{ ok: true; id: string } | { ok: false; error: "name" | "gone" }> {
  if (!(await isAuthed())) redirect("/login");
  const form = cleanSeries(raw);
  if (!form.name) return { ok: false, error: "name" };
  const saved = saveSeries(typeof id === "string" ? id : null, form);
  if (!saved) return { ok: false, error: "gone" };
  revalidatePath("/", "layout");
  return { ok: true, id: saved };
}

export async function deleteSeriesAction(id: string): Promise<void> {
  if (!(await isAuthed())) redirect("/login");
  deleteSeries(String(id));
  revalidatePath("/", "layout");
  redirect("/manage/essays");
}
