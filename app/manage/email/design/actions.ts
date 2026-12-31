"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getArticle, listArticleDrafts, listPublicArticles, type ArticleRow } from "@/lib/articles";
import { isAuthed } from "@/lib/auth";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected, replyTo, siteOrigin } from "@/lib/email/config";
import { cleanDesign, OWN_HTML_MAX, type EmailDesign, type Finding } from "@/lib/email/design";
import { essayLetter, withLeaveLink } from "@/lib/email/essay";
import { sendOne } from "@/lib/email/lettermint";
import { bringPictures, cleanOwnHtml, tooLongForGmail } from "@/lib/email/own-html";
import { ownHtml, savedDesign, saveDesign, takeTest } from "@/lib/email/saved-design";
import { countSent, leftThisMonth } from "@/lib/email/usage";
import { composeWelcome } from "@/lib/email/welcome";
import { cleanWelcome, type Welcome } from "@/lib/email/welcome-shape";

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

/** Until she has written anything, the preview shows this. */
const EXAMPLE: ArticleRow = {
  id: "example",
  title: "The title of your essay",
  subtitle: "A line that says what it’s about",
  content_html:
    "<p>This is where your essay goes. Once you’ve written one, you’ll see it here instead.</p><p>Every essay you email comes in the design you choose on this page, with your own words at the end.</p><blockquote data-pull=\"true\"><p>A pull quote stands out like this.</p></blockquote><p>Pictures, headings, lists and links come along from the editor.</p>",
  rest_html: null,
  slug: null,
  cover_media_id: null,
  published_at: null,
  edited_at: null,
  created_at: "",
  visibility: "public",
};

/** What a design page or the publish step is trying out. Without `design`, the saved one. */
export type Trial = { post?: string | null; design?: EmailDesign; html?: string; /** the welcome email instead of an essay */ welcome?: Welcome };

function trial({ post, design, html, welcome }: Trial) {
  const article = (post ? getArticle(String(post)) : null) ?? listPublicArticles(1)[0] ?? listArticleDrafts()[0] ?? EXAMPLE;
  const chosen = design ? cleanDesign(design) : savedDesign();
  const raw = html === undefined ? ownHtml() : String(html).slice(0, OWN_HTML_MAX);
  const letter = welcome ? composeWelcome(cleanWelcome(welcome), chosen, raw) : essayLetter(article, true, chosen, raw);
  return { chosen, raw, subject: letter.subject, html: withLeaveLink(letter.html, "#"), text: withLeaveLink(letter.text, siteOrigin()) };
}

export type Preview = { html: string; subject: string; findings: Finding[]; usable: boolean };

export async function previewEmailAction(what: Trial): Promise<Preview> {
  await gate();
  const made = trial(what);
  const own = made.chosen.look === "own" ? cleanOwnHtml(made.raw) : null;
  const findings = own ? [...own.findings] : [];
  if (own?.usable && tooLongForGmail(made.html)) findings.push({ kind: "bad", text: "This essay in your HTML is over 102 KB, and Gmail would cut off the end." });
  return { html: made.html, subject: made.subject, findings, usable: own?.usable ?? true };
}

export type DesignSaved = { ok: true; html: string; missing: number } | { ok: false; error: "essay" | "long" };

export async function saveEmailDesignAction(design: EmailDesign, html: string): Promise<DesignSaved> {
  await gate();
  const chosen = cleanDesign(design);
  const raw = String(html);
  if (chosen.look !== "own") {
    saveDesign(chosen, null);
    revalidatePath("/manage/email");
    return { ok: true, html: raw, missing: 0 };
  }
  if (raw.length > OWN_HTML_MAX) return { ok: false, error: "long" };
  if (!cleanOwnHtml(raw).usable) return { ok: false, error: "essay" };
  const brought = await bringPictures(raw);
  saveDesign(chosen, brought.html);
  revalidatePath("/manage/email");
  return { ok: true, ...brought };
}

export type TestResult = "ok" | "to" | "enough" | "limit" | "failed";

/** One email to look at in a real inbox. */
export async function sendTestEssayAction(to: string, what: Trial): Promise<TestResult> {
  await gate();
  const address = cleanEmail(String(to));
  if (!address) return "to";
  if (!emailConnected()) return "failed";
  if ((leftThisMonth() ?? 1) <= 0) return "limit";
  if (!takeTest(address)) return "enough";
  const { subject, html, text } = trial(what);
  const result = await sendOne({ to: address, subject: `Test: ${subject}`, html, text, replyTo: replyTo(), key: `test:${randomUUID()}` });
  if (result.ok) countSent(1);
  else console.error("[email] test not sent:", result.detail);
  return result.ok ? "ok" : result.why === "limit" ? "limit" : "failed";
}
