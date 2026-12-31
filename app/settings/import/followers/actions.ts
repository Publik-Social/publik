"use server";

import { Group } from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { followReplyDeps } from "@/federation";
import { addOldAddress, closeDoors, oldAddresses, openDoors, removeOldAddress } from "@/lib/arriving";
import { isAuthed } from "@/lib/auth";
import { lookupTarget } from "@/lib/follow";
import { acceptAllFollowRequests } from "@/lib/follow-requests";
import { lookup, myActor } from "@/lib/moves";
import { sendProfileUpdate } from "@/lib/profile-update";

const PAGE = "/settings/import/followers";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

export async function linkOldAddressAction(form: FormData) {
  await gate();
  const target = lookupTarget(String(form.get("address") ?? "").slice(0, 300));
  if (!target) redirect(`${PAGE}?error=invalid`);
  const actor = await lookup(target).catch(() => null);
  if (!actor || actor instanceof Group) redirect(`${PAGE}?error=lookup`);
  const uri = actor.id!.href;
  if (uri === myActor()) redirect(`${PAGE}?error=self`);
  addOldAddress(uri, `@${actor.preferredUsername?.toString() ?? "?"}@${new URL(uri).host}`);
  await sendProfileUpdate();
  redirect(PAGE);
}

export async function unlinkOldAddressAction(uri: string) {
  await gate();
  removeOldAddress(uri);
  await sendProfileUpdate();
  redirect(PAGE);
}

/** Let new followers in without asking for a week. Whoever asked since the old address was added comes in too. */
export async function setDoorsAction(open: boolean): Promise<{ ok: boolean }> {
  await gate();
  const since = oldAddresses().map((a) => a.added_at).sort()[0];
  if (open && !since) return { ok: false };
  if (open) {
    openDoors();
    await acceptAllFollowRequests(followReplyDeps(), since);
  } else closeDoors();
  revalidatePath("/activity");
  revalidatePath(PAGE);
  return { ok: true };
}
