/**
 * Publik's own mark at the very bottom of an email, like the last page of a
 * book: the word Publik and one line on what it is. It's Publik speaking, not
 * the person who sends. Essays and invitations have it whole; receipts,
 * confirmations and news about an event only a line in the small print; what
 * is cancelled or over has none. Anyone on Creator, or running Publik
 * themselves, can turn it off at Manage > Email list > Design.
 */
import { hasCommunity } from "@/lib/community";
import { siteOrigin } from "@/lib/email/config";
import type { EmailDesign } from "@/lib/email/design";
import { C, SERIF } from "@/lib/email/letter";
import { savedDesign } from "@/lib/email/saved-design";

export type Credit = "whole" | "line" | "none";

const HOME = "https://publik.social";
const WHAT = "Social media that belongs to you.";
const LINE = "social media that belongs to you.";

/** Off only counts with Creator: back on Personal, the mark is back too. */
const shows = (design: EmailDesign = savedDesign()): boolean => design.credit || !hasCommunity();

/** The whole mark. The classes are the essay's, for dark mode, where `.w` becomes the light word. */
export function creditHtml(design?: EmailDesign): string {
  if (!shows(design)) return "";
  return `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:44px 0 6px;text-align:center;">
<a class="i" href="${HOME}" style="font-family:${SERIF};color:${C.ink};text-decoration:none;"><img class="w" src="${siteOrigin()}/email/publik-word.png" width="90" height="26" alt="Publik" style="display:block;margin:0 auto;border:0;width:90px;height:26px;font-family:${SERIF};font-size:20px;line-height:26px;color:${C.ink};"><span class="t" style="display:block;padding:8px 0 0;font-style:italic;font-size:17px;line-height:1.4;color:${C.ink2};">${WHAT}</span></a>
</td></tr></table>`;
}

/** "with Publik, ...": the end of a sentence that starts with "Sent". Null when it's turned off. */
export const creditLine = (): string | null =>
  shows() ? `with <a href="${HOME}" style="font-family:${SERIF};font-size:16px;line-height:1;color:${C.ink};text-decoration:underline;">Publik</a>, ${LINE}` : null;

/** Either of them in plain text. */
export const creditText = (credit: Credit, design?: EmailDesign): string | null =>
  credit === "none" || !shows(design) ? null : credit === "whole" ? `Publik\n${WHAT}\n${HOME}` : `Sent with Publik, ${LINE}\n${HOME}`;
