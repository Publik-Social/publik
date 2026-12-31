"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getArticle } from "@/lib/articles";
import { isAuthed } from "@/lib/auth";
import { commentToPick, linkToPick, postToPick, readerToPick } from "@/lib/pick-posts";
import { safeUrl } from "@/lib/people-href";
import type { Size } from "@/lib/pick-size";
import { addPick, isCollected, NEXT, savePicks, throwAway, takeCollected, type Pick, type PicksDraft } from "@/lib/picks";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

/** A link she pasted, with the title and picture its page has. "example.com/x" is fine too. */
export async function addPickAction(essay: string, raw: string): Promise<Pick | "link" | "full" | "gone"> {
  await gate();
  const id = String(essay);
  if (!getArticle(id)) return "gone";
  const typed = String(raw).trim();
  const url = safeUrl(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`);
  if (!url || /\s/.test(typed) || !new URL(url).hostname.includes(".") || url.length > 2000) return "link";
  return (await addPick(id, await linkToPick(url))) ?? "full";
}

export async function addPickHeadingAction(essay: string): Promise<Pick | "full" | "gone"> {
  await gate();
  if (!getArticle(String(essay))) return "gone";
  return (await addPick(String(essay), { kind: "heading", title: "" })) ?? "full";
}

/** One of the things to choose from (thingsToPick): something collected, or a post of hers. */
export async function choosePickAction(essay: string, what: { id: string; collected: boolean }): Promise<Pick | "full" | "gone"> {
  await gate();
  const id = String(essay);
  if (!getArticle(id)) return "gone";
  if (what.collected) return takeCollected(String(what.id), id) ?? "full";
  const post = await postToPick(String(what.id));
  return post ? ((await addPick(id, post)) ?? "full") : "gone";
}

export async function throwAwayAction(id: string): Promise<void> {
  await gate();
  throwAway(String(id));
}

export type Collected = "added" | "already" | "closed" | "full";

/** "Add to newsletter" on a post, or on something from a blog: it waits for the next one. */
export async function collectAction({ uri, link }: { uri?: string; link?: string }): Promise<Collected> {
  await gate();
  const url = link ? safeUrl(String(link)) : null;
  if (isCollected({ uri: uri && String(uri), url: url ?? undefined })) return "already";
  const pick = uri ? await postToPick(String(uri)) : url ? await linkToPick(url) : null;
  if (!pick) return "closed";
  if (!(await addPick(NEXT, pick))) return "full";
  revalidatePath("/write", "layout");
  return "added";
}

/** A reader's comment, or the reader themselves, kept for the next newsletter: only with their yes. */
export async function collectFromReaderAction(what: "comment" | "reader", id: string): Promise<Collected> {
  await gate();
  const pick = what === "comment" ? commentToPick(String(id)) : readerToPick(String(id));
  if (!pick) return "closed";
  if (isCollected({ uri: pick.post!.uri })) return "already";
  if (!(await addPick(NEXT, pick))) return "full";
  revalidatePath("/write", "layout");
  return "added";
}

const SIZES: (Size | null)[] = ["large", "small", "words"];

export async function savePicksAction(essay: string, draft: PicksDraft): Promise<boolean> {
  await gate();
  if (!getArticle(String(essay))) return false;
  // from the browser, so nothing about its shape is taken for granted
  savePicks(String(essay), {
    heading: String(draft?.heading ?? ""),
    items: (Array.isArray(draft?.items) ? draft.items : [])
      .slice(0, 200)
      .map((i) => ({ id: String(i.id), title: String(i.title ?? ""), why: String(i.why ?? ""), quote: String(i.quote ?? ""), size: SIZES.includes(i.size) ? i.size : null })),
    removed: (Array.isArray(draft?.removed) ? draft.removed : []).slice(0, 200).map(String),
  });
  return true;
}
