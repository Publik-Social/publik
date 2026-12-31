"use server";

/** What people who join a group with only an email press (lib/groups-by-email): asking, signing in, writing, leaving. */
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { keepSignedIn, signedIn, staySignedIn } from "@/app/groups/signed-in";
import { deleteByEmailMember, groupContext, postByEmailMember } from "@/federation/groups";
import { sendLink } from "@/lib/group-mail";
import { getGroup, getGroupPostById, getMember, type GroupPost } from "@/lib/groups";
import { askByEmail, emailMemberByToken, endSession, enterByLink, forgetEmailMember, isPace, sessionCookie, setPace, type Asked, type AskInput } from "@/lib/groups-by-email";
import { clientIp } from "@/lib/login-limit";

const POST_MAX = 5000;
/** more than anyone writes, less than a flood */
const POSTS_AN_HOUR = 30;

export async function askByEmailAction(groupId: string, input: AskInput): Promise<Asked> {
  const group = getGroup(String(groupId));
  if (!group) return { error: "closed" };
  const ask = { name: String(input?.name ?? ""), email: String(input?.email ?? ""), signIn: input?.signIn === true };
  return askByEmail(group, ask, clientIp(await headers()), (member, token) => sendLink(group, member, token));
}

/** The button behind the link. */
export async function enterAction(groupId: string, token: string): Promise<{ error: "gone" | "closed" }> {
  const done = enterByLink(String(groupId), String(token));
  if ("error" in done) return done;
  await keepSignedIn(String(groupId), done.session);
  revalidatePath(`/groups/${groupId}`);
  redirect(`/groups/${groupId}`);
}

export type Wrote = "shared" | "waiting" | "empty" | "often" | "refused" | "out";

export async function writeInGroupAction(groupId: string, text: string, answersId: string | null): Promise<Wrote> {
  const group = getGroup(String(groupId));
  const me = group && (await signedIn(group.id));
  if (!group || !me) return "out";
  const body = String(text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, POST_MAX);
  if (!body) return "empty";
  const answers = answersId ? getGroupPostById(String(answersId)) : null;
  if (answersId && (!answers || answers.group_id !== group.id || answers.state !== "shared")) return "refused";
  const recent = db.prepare("SELECT COUNT(*) AS n FROM group_posts WHERE group_id = ? AND actor_uri = ? AND created_at > ?").get(group.id, me.member.actor_uri, new Date(Date.now() - 3_600_000).toISOString()) as { n: number };
  if (recent.n >= POSTS_AN_HOUR) return "often";
  const done = await postByEmailMember(groupContext(), group, me.member, body, answers);
  if (done === "refuse") return "refused";
  await staySignedIn(group.id);
  revalidatePath(`/groups/${group.id}`);
  return done === "wait" ? "waiting" : "shared";
}

export async function deleteMyPostAction(groupId: string, postId: string): Promise<boolean> {
  const me = await signedIn(String(groupId));
  const post = getGroupPostById(String(postId));
  if (!me || !post || post.group_id !== me.member.group_id || post.actor_uri !== me.member.actor_uri || (post.state !== "shared" && post.state !== "waiting")) return false;
  await deleteByEmailMember(groupContext(), post);
  revalidatePath(`/groups/${post.group_id}`);
  return true;
}

export async function signOutOfGroupAction(groupId: string): Promise<void> {
  const id = String(groupId);
  if (!getGroup(id)) redirect("/");
  await dropCookie(id);
  redirect(`/groups/${id}`);
}

async function dropCookie(groupId: string): Promise<void> {
  const jar = await cookies();
  const name = sessionCookie(groupId);
  const token = jar.get(name)?.value;
  if (token) endSession(token);
  jar.set(name, "", { path: `/groups/${groupId}`, maxAge: 0 });
}

/* ---- from the link in any email, signed in or not ---- */

export async function setPaceAction(groupId: string, mailToken: string, pace: string): Promise<{ ok: boolean }> {
  const member = emailMemberByToken(String(groupId), String(mailToken));
  if (!member || !isPace(pace)) return { ok: false };
  setPace(member.id, pace);
  return { ok: true };
}

/** Out of the group, and the address is deleted. Taking the posts along needs them signed in: anyone can have been forwarded an email. */
export async function leaveByEmailAction(groupId: string, mailToken: string, withPosts: boolean): Promise<boolean> {
  const id = String(groupId);
  const member = emailMemberByToken(id, String(mailToken));
  // a blocked address is kept, so it's still blocked if it asks again
  if (!member || getMember(id, member.actor_uri)?.state === "blocked") return false;
  const me = await signedIn(id);
  const own = me?.email.id === member.id;
  if (withPosts && !own) return false;
  if (withPosts) {
    const posts = db.prepare("SELECT * FROM group_posts WHERE group_id = ? AND actor_uri = ? AND state IN ('shared', 'waiting')").all(id, member.actor_uri) as GroupPost[];
    for (const post of posts) await deleteByEmailMember(groupContext(), { ...post }).catch((error) => console.error("[groups] couldn't take a post back:", error));
  }
  forgetEmailMember(id, member.actor_uri);
  if (own) await dropCookie(id);
  revalidatePath(`/groups/${id}`);
  return true;
}
