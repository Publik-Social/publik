"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getArticle, type ArticleRow } from "@/lib/articles";
import { isAuthed } from "@/lib/auth";
import {
  answerComment,
  confirmComment,
  confirmLine,
  deleteComment,
  forgetCommenter,
  letIn,
  lineLink,
  mailFriend,
  noMoreLetters,
  writeAsWriter,
  writeComment,
  type CommentAnswer,
  type CommentInput,
  type SendAnswer,
  type SendInput,
} from "@/lib/comments";
import { clientIp } from "@/lib/login-limit";
import { getProfile } from "@/lib/profile";
import { readingAs } from "@/lib/support/reading";

/** What a browser sends is never trusted to have the right shape: lib/comments cleans every field. */
const published = (id: unknown): ArticleRow | null => {
  const article = typeof id === "string" ? getArticle(id) : null;
  return article?.published_at && article.slug ? article : null;
};
const refresh = (article: ArticleRow | null) => {
  if (article?.slug) revalidatePath(`/a/${article.slug}`);
  revalidatePath("/activity");
};
const ip = async () => clientIp(await headers());

export async function commentAction(essay: string, input: CommentInput): Promise<CommentAnswer> {
  const article = published(essay);
  if (!article) return "closed";
  const writer = await isAuthed();
  const answer = writer ? writeAsWriter(article, input, getProfile().name) : await writeComment(article, input, (await readingAs()) != null, await ip());
  if (answer === "shown") refresh(article);
  return answer;
}

export async function lineLinkAction(essay: string, input: SendInput): Promise<SendAnswer> {
  const article = published(essay);
  return article ? lineLink(article, input, await ip(), (await isAuthed()) ? getProfile().name : null) : { ok: false, error: "closed" };
}

export async function mailFriendAction(essay: string, input: SendInput & { email?: string; friend: string }): Promise<SendAnswer> {
  const article = published(essay);
  return article ? mailFriend(article, input, await ip()) : { ok: false, error: "closed" };
}

/** "Not you?" on a shared computer. */
export async function forgetCommenterAction(): Promise<void> {
  await forgetCommenter();
}

/* ---- the buttons behind links in emails ---- */

export async function confirmCommentAction(token: string) {
  const done = await confirmComment(String(token));
  if (done) revalidatePath(done.href.split("#")[0]);
  return done;
}
export async function confirmLineAction(token: string) {
  return confirmLine(String(token));
}
export async function noMoreAction(address: string): Promise<boolean> {
  return noMoreLetters(String(address));
}

/* ---- hers ---- */

async function hers(essay: string): Promise<ArticleRow | null> {
  if (!(await isAuthed())) throw new Error("not signed in");
  return getArticle(String(essay));
}

export async function letInAction(essay: string, id: string): Promise<void> {
  const article = await hers(essay);
  letIn(String(id));
  refresh(article);
}
export async function deleteCommentAction(essay: string, id: string): Promise<void> {
  const article = await hers(essay);
  deleteComment(String(id));
  refresh(article);
}
export async function answerCommentAction(essay: string, id: string, answer: string): Promise<void> {
  const article = await hers(essay);
  await answerComment(String(id), String(answer));
  refresh(article);
}
