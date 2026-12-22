"use server";

/**
 * The owner's group controls (lib/groups, federation/groups), plus the
 * visitor's "Join from your app". Kept apart from app/actions.ts so groups
 * stay one feature in one place.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { hasCommunity } from "@/lib/community";
import {
  createGroup,
  getGroup,
  getGroupPostById,
  groupHandle,
  groupIdProblem,
  listGroups,
  MAX_GROUPS,
  setPinned,
  updateGroup,
  type JoinMode,
  type PostMode,
} from "@/lib/groups";
import {
  approveMember,
  approvePost,
  blockMember,
  closeGroup,
  dropMember,
  groupContext,
  publishGroupNote,
  removePost,
} from "@/federation/groups";

const NAME_MAX = 60;
const SUMMARY_MAX = 500;
const RULES_MAX = 2000;
const POST_MAX = 5000;

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

/** A form value, trimmed, capped, with the browser's \r\n line breaks made plain \n. */
const field = (form: FormData, key: string, max: number) =>
  String(form.get(key) ?? "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, max);

function ownGroup(id: string) {
  const group = getGroup(id);
  if (!group) redirect("/groups");
  return group;
}

export async function createGroupAction(form: FormData) {
  await gate();
  // starting a group takes the Community add-on on hosted Publik
  if (!hasCommunity()) redirect("/groups?error=plan");
  if (listGroups().length >= MAX_GROUPS) redirect("/groups?error=limit");
  const id = field(form, "id", 40).toLowerCase().replace(/^@/, "");
  const name = field(form, "name", NAME_MAX);
  if (!name) redirect("/groups?error=name");
  const problem = groupIdProblem(id);
  if (problem) redirect(`/groups?error=${problem}`);
  createGroup({ id, name, summary: field(form, "summary", SUMMARY_MAX), rules: field(form, "rules", RULES_MAX) });
  revalidatePath("/groups");
  redirect(`/groups/${id}/manage?created=1`);
}

export async function saveGroupAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  const name = field(form, "name", NAME_MAX);
  if (!name) redirect(`/groups/${group.id}/manage?error=name`);
  updateGroup(group.id, {
    name,
    summary: field(form, "summary", SUMMARY_MAX),
    rules: field(form, "rules", RULES_MAX),
    join_mode: (form.get("join_mode") === "approve" ? "approve" : "open") as JoinMode,
    post_mode: (form.get("post_mode") === "owner" ? "owner" : "members") as PostMode,
    review_first_post: form.get("review_first_post") === "1",
  });
  // members' servers refresh the group's name and description from this
  await sendProfileUpdate(group.id);
  revalidatePath(`/groups/${group.id}`);
  redirect(`/groups/${group.id}/manage?saved=1`);
}

/** Tell members' servers the group's profile changed. Best effort. */
async function sendProfileUpdate(groupId: string) {
  try {
    const { Update, PUBLIC_COLLECTION } = await import("@fedify/vocab");
    const { buildGroupActor } = await import("@/federation/groups");
    const ctx = groupContext();
    const group = getGroup(groupId)!;
    const actor = await buildGroupActor(ctx, group);
    await ctx.sendActivity(
      { identifier: groupId },
      "followers",
      new Update({
        id: new URL(`#update/${Date.now()}`, ctx.getActorUri(groupId)),
        actor: ctx.getActorUri(groupId),
        to: PUBLIC_COLLECTION,
        object: actor,
      }),
      { preferSharedInbox: true },
    );
  } catch (error) {
    console.error("[groups] profile update failed:", error);
  }
}

export async function closeGroupAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  if (field(form, "confirm", 40) !== group.id) redirect(`/groups/${group.id}/manage?error=confirm`);
  await closeGroup(groupContext(), group.id);
  revalidatePath("/groups");
  redirect("/groups?closed=1");
}

export async function memberAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  // Activity answers join requests too, and stays where it is
  const inActivity = field(form, "from", 20) === "activity";
  const actor = field(form, "actor", 2000);
  const decision = field(form, "decision", 20);
  const ctx = groupContext();
  try {
    if (decision === "approve") await approveMember(ctx, group.id, actor);
    else if (decision === "remove") await dropMember(ctx, group.id, actor);
    else if (decision === "block") await blockMember(ctx, group.id, actor);
  } catch (error) {
    console.error("[groups] member action failed:", error);
    redirect(inActivity ? "/activity?error=group" : `/groups/${group.id}/manage?error=reach#members`);
  }
  revalidatePath(`/groups/${group.id}`);
  redirect(inActivity ? "/activity" : `/groups/${group.id}/manage#members`);
}

export async function postAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  const post = getGroupPostById(field(form, "post", 40));
  if (!post || post.group_id !== group.id) redirect(`/groups/${group.id}/manage`);
  const decision = field(form, "decision", 20);
  const ctx = groupContext();
  try {
    if (decision === "approve") await approvePost(ctx, post);
    else if (decision === "remove") await removePost(ctx, post);
    else if (decision === "pin") setPinned(post.id, true);
    else if (decision === "unpin") setPinned(post.id, false);
  } catch (error) {
    console.error("[groups] post action failed:", error);
    redirect(`/groups/${group.id}/manage?error=reach#posts`);
  }
  revalidatePath(`/groups/${group.id}`);
  redirect(`/groups/${group.id}/manage#${decision === "approve" ? "waiting" : "posts"}`);
}

export async function writeAsGroupAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  const body = field(form, "body", POST_MAX);
  if (!body) redirect(`/groups/${group.id}`);
  const pin = form.get("pin") === "1";
  try {
    const post = await publishGroupNote(groupContext(), group.id, body);
    if (pin) setPinned(post.id, true);
  } catch (error) {
    console.error("[groups] group post delivery failed:", error);
  }
  revalidatePath(`/groups/${group.id}`);
  redirect(`/groups/${group.id}`);
}

/** A visitor's "Join from your app": their own server's follow page, with the group filled in. */
export async function joinFromAppAction(groupId: string, address: string): Promise<{ url: string } | { error: "address" | "unreachable" }> {
  const { parseAddress, subscribeUrl } = await import("@/lib/remote-follow");
  if (!getGroup(groupId)) return { error: "unreachable" };
  if (typeof address !== "string" || address.length > 320 || !parseAddress(address)) return { error: "address" };
  const url = await subscribeUrl(address, groupHandle(groupId).replace(/^@/, ""));
  return url ? { url } : { error: "unreachable" };
}
