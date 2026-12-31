"use server";

/**
 * The owner's group controls (lib/groups, federation/groups), plus the
 * visitor's "Join from your app". Kept apart from app/actions.ts so groups
 * stay one feature in one place.
 */
import { isKind, WORDS_MAX, type Paper } from "@/lib/events/paper";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { isAuthed } from "@/lib/auth";
import { clientIp } from "@/lib/login-limit";
import { mayLookUp } from "@/lib/visitor-limit";
import { deleteMedia } from "@/lib/media";
import { toGroupLanguage } from "@/lib/group-words";
import { groupLimit, memberLimit } from "@/lib/community";
import {
  countMembers,
  createGroup,
  getGroup,
  getGroupPostById,
  groupHandle,
  groupIdProblem,
  listGroups,
  setGroupsOn,
  setPinned,
  updateGroup,
  setGroupCover,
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
  if (!group) redirect("/manage");
  return group;
}

export async function createGroupAction(form: FormData) {
  await gate();
  // on hosted Publik the plan says how many
  if (listGroups().length >= groupLimit()) redirect("/settings/features");
  const id = field(form, "id", 40).toLowerCase().replace(/^@/, "");
  const name = field(form, "name", NAME_MAX);
  if (!name) redirect("/settings/features/group?error=name");
  const problem = groupIdProblem(id);
  if (problem) redirect(`/settings/features/group?error=${problem}`);
  createGroup({
    id,
    name,
    summary: field(form, "summary", SUMMARY_MAX),
    rules: field(form, "rules", RULES_MAX),
    visibility: form.get("visibility") === "members" ? "members" : "public",
  });
  revalidatePath("/");
  setGroupsOn(true);
  redirect("/?kind=groups&started=1");
}

export async function saveGroupAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  const name = field(form, "name", NAME_MAX);
  if (!name) redirect(`/manage/groups/${group.id}?error=name`);
  updateGroup(group.id, {
    name,
    summary: field(form, "summary", SUMMARY_MAX),
    rules: field(form, "rules", RULES_MAX),
    join_mode: group.join_mode,
    post_mode: group.post_mode,
    review_first_post: group.review_first_post === 1,
    language: toGroupLanguage(field(form, "language", 10)),
  });
  // members' servers refresh the group's name and description from this
  await sendProfileUpdate(group.id);
  revalidatePath(`/groups/${group.id}`);
  redirect(`/manage/groups/${group.id}?saved=1`);
}

/**
 * The cover photo: an image she just uploaded (an unattached media row), or
 * null to go back to the lettered cover. `paper`: what it was drawn from, when it isn't a photo. Members' apps get the new picture.
 */
export async function setGroupCoverAction(groupId: string, mediaId: string | null, paper?: Paper): Promise<{ ok: boolean }> {
  await gate();
  const group = getGroup(String(groupId));
  if (!group) return { ok: false };
  if (mediaId !== null) {
    const row = db.prepare("SELECT mime, post_id FROM media WHERE id = ?").get(String(mediaId)) as { mime: string; post_id: string | null } | undefined;
    if (!row || !row.mime.startsWith("image/") || row.post_id != null) return { ok: false };
  }
  const replaced = setGroupCover(group.id, mediaId === null ? null : String(mediaId), isKind(paper?.kind) ? { kind: paper.kind, words: String(paper.words ?? "").trim().slice(0, WORDS_MAX) } : null);
  if (replaced) deleteMedia(replaced);
  await sendProfileUpdate(group.id);
  revalidatePath(`/groups/${group.id}`);
  revalidatePath(`/manage/groups/${group.id}`);
  revalidatePath("/");
  return { ok: true };
}

/** Who can join, who can post, and first posts: each saved as soon as it changes. */
export async function groupRuleAction(groupId: string, rule: "join_mode" | "post_mode" | "review_first_post" | "visibility" | "weekly_issue", value: string | boolean): Promise<{ ok: boolean }> {
  await gate();
  const group = getGroup(String(groupId));
  if (!group) return { ok: false };
  if (rule === "weekly_issue") {
    const { setWeeklyIssue } = await import("@/lib/group-issues");
    setWeeklyIssue(group.id, value === true);
    return { ok: true };
  }
  const next = { ...group, review_first_post: group.review_first_post === 1 };
  if (rule === "join_mode") next.join_mode = value === "approve" ? "approve" : "open";
  else if (rule === "post_mode") next.post_mode = value === "owner" ? "owner" : "members";
  else if (rule === "review_first_post") next.review_first_post = value === true;
  else if (rule === "visibility") next.visibility = value === "members" ? "members" : "public";
  else return { ok: false };
  updateGroup(group.id, next);
  // joining and reading show in the group's profile: other servers put a lock on it
  if (rule === "join_mode" || rule === "visibility") await sendProfileUpdate(group.id);
  revalidatePath(`/groups/${group.id}`);
  if (rule === "visibility") revalidatePath(`/manage/groups/${group.id}`);
  return { ok: true };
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
  if (field(form, "confirm", 40) !== group.id) redirect(`/manage/groups/${group.id}?error=confirm`);
  await closeGroup(groupContext(), group.id);
  revalidatePath("/");
  redirect("/settings/features?closed=1");
}

export async function memberAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  // Activity answers join requests too, and stays where it is
  const inActivity = field(form, "from", 20) === "activity";
  const actor = field(form, "actor", 2000);
  const decision = field(form, "decision", 20);
  const ctx = groupContext();
  if (decision === "approve" && countMembers(group.id) >= memberLimit()) redirect(inActivity ? "/activity?error=full" : `/manage/groups/${group.id}?error=full#members`);
  try {
    if (decision === "approve") await approveMember(ctx, group.id, actor);
    else if (decision === "remove") await dropMember(ctx, group.id, actor);
    else if (decision === "block") await blockMember(ctx, group.id, actor);
  } catch (error) {
    console.error("[groups] member action failed:", error);
    redirect(inActivity ? "/activity?error=group" : `/manage/groups/${group.id}?error=reach#members`);
  }
  revalidatePath(`/groups/${group.id}`);
  redirect(inActivity ? "/activity" : `/manage/groups/${group.id}#members`);
}

export async function postAction(form: FormData) {
  await gate();
  const group = ownGroup(field(form, "group", 40));
  const post = getGroupPostById(field(form, "post", 40));
  if (!post || post.group_id !== group.id) redirect(`/manage/groups/${group.id}`);
  const decision = field(form, "decision", 20);
  const ctx = groupContext();
  try {
    if (decision === "approve") await approvePost(ctx, post);
    else if (decision === "remove") await removePost(ctx, post);
    else if (decision === "pin") setPinned(post.id, true);
    else if (decision === "unpin") setPinned(post.id, false);
  } catch (error) {
    console.error("[groups] post action failed:", error);
    redirect(`/manage/groups/${group.id}?error=reach#posts`);
  }
  revalidatePath(`/groups/${group.id}`);
  redirect(`/manage/groups/${group.id}#${decision === "approve" ? "waiting" : "posts"}`);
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
/** "Sign in with Mastodon": where to send the visitor to sign in on their own server. */
export async function signInToJoinAction(groupId: string, server: string): Promise<{ url: string } | { error: "server" | "unsupported" | "unreachable" }> {
  if (!getGroup(String(groupId)) || !mayLookUp(clientIp(await headers()))) return { error: "unreachable" };
  const { beginJoin } = await import("@/lib/mastodon-join");
  const res = await beginJoin(String(groupId), String(server ?? ""));
  if ("url" in res) return res;
  return { error: res.error === "server" ? "server" : "unsupported" };
}

export async function joinFromAppAction(groupId: string, address: string): Promise<{ url: string } | { error: "address" | "unreachable" }> {
  const { parseAddress, subscribeUrl } = await import("@/lib/remote-follow");
  if (!getGroup(groupId)) return { error: "unreachable" };
  if (!mayLookUp(clientIp(await headers()))) return { error: "unreachable" };
  if (typeof address !== "string" || address.length > 320 || !parseAddress(address)) return { error: "address" };
  const url = await subscribeUrl(address, groupHandle(groupId).replace(/^@/, ""));
  return url ? { url } : { error: "unreachable" };
}

/** Leave a group on another server (her Groups tab): unfollowing it is leaving. */
export async function leaveGroupAction(form: FormData) {
  await gate();
  const { unfollowHandle } = await import("@/lib/follow");
  await unfollowHandle(String(form.get("actor_uri") ?? ""));
  revalidatePath("/");
  redirect("/?kind=groups");
}
