/**
 * The short emails that aren't essays: confirmations, receipts, tests. Warm
 * paper, a white card with rounded corners, and first of all what it is
 * and who it's from. Tables and
 * inline styles, because Gmail and Outlook need them. Essays have their own
 * designs (lib/email/essay). No pixel, no rewritten links.
 */
import { siteHost, siteOrigin } from "@/lib/email/config";
import { creditLine, creditText, type Credit } from "@/lib/email/credit";
import { getProfile } from "@/lib/profile";

export type Letter = { subject: string; html: string; text: string };

export const C = { paper: "#FAF8F4", card: "#FFFFFF", ink: "#0F1D36", ink2: "#2E3A52", muted: "#5F6677", soft: "#F2EFE9", line: "#E6E2DA", blue: "#2B55A3" };
export const SERIF = "'Newsreader', Georgia, 'Times New Roman', serif";
export const SANS = "'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
export const MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** No web fonts and no hidden preview text: a short email doesn't need them, and spam filters like both least in one. */
function shell({ title, picture, body, footer }: { title: string; picture?: string; body: string; footer: string }): string {
  const origin = siteOrigin();
  const name = getProfile().name;
  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
:root{color-scheme:light only;supported-color-schemes:light only;}
body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
@media (max-width:640px){.card{padding:26px 20px 14px !important;}.title{font-size:32px !important;}}
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper};">
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${C.paper}" style="background:${C.paper};">
<tr><td align="center" style="padding:28px 12px 40px;">
<!--[if mso]><table role="presentation" width="612" align="center" border="0" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width:612px;margin:0 auto;">
<tr><td style="padding:0 8px 16px;"><a href="${esc(origin)}/" style="font-family:${SERIF};font-size:24px;line-height:1.1;letter-spacing:-0.02em;color:${C.ink};text-decoration:none;">${esc(name)}</a></td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:24px;overflow:hidden;">
${picture ? `<img src="${esc(picture)}" width="610" alt="" style="display:block;border:0;width:100%;height:auto;border-radius:23px 23px 0 0;">` : ""}
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td class="card" style="padding:${picture ? 30 : 36}px 38px 20px;">
${body}
</td></tr></table>
</td></tr>
<tr><td style="padding:22px 8px 0;font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};">${footer}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

const kicker = (text: string) =>
  `<p style="margin:0 0 12px;font-family:${MONO};font-size:11px;font-weight:500;letter-spacing:0.06em;text-transform:uppercase;color:${C.blue};">${text}</p>`;
/** Somebody's own words are large while they're few, and keep their line breaks. */
const title = (text: string, said = false) => {
  const size = !said ? 40 : text.length > 280 ? 21 : text.length > 120 ? 27 : 36;
  return `<h1${size > 32 ? ` class="title"` : ""} style="margin:0;font-family:${SERIF};font-size:${size}px;font-weight:400;line-height:${size > 30 ? (said ? 1.16 : 1.08) : 1.38};letter-spacing:${size > 30 ? -0.022 : -0.008}em;color:${C.ink};">${esc(text).replace(/\n/g, "<br>")}</h1>`;
};
const person = ({ face, name, line }: NonNullable<Note["person"]>) =>
  `<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:0 0 22px;"><tr>${face ? `<td valign="middle" style="padding:0 13px 0 0;"><img src="${esc(face)}" width="44" height="51" alt="" style="display:block;border:0;width:44px;height:51px;border-radius:22px 22px 5px 5px;"></td>` : ""}<td valign="middle"><div style="font-family:${SANS};font-size:15px;font-weight:600;line-height:1.4;color:${C.ink};">${esc(name)}</div><div style="font-family:${SANS};font-size:14px;line-height:1.45;color:${C.muted};">${esc(line)}</div></td></tr></table>`;

export type Note = {
  subject: string;
  kicker?: string;
  /** instead of the kicker: who this is from, with a face when there is one */
  person?: { face?: string | null; name: string; line: string };
  /** a heading, or with `said` somebody's own words */
  title: string;
  said?: boolean;
  /** across the top of the card, twice as wide as it's high */
  picture?: string;
  /** plain text, one string per paragraph */
  paragraphs: string[];
  /** other people's words, with who said them */
  quotes?: { by: string; text: string; marked?: boolean }[];
  button?: { label: string; url: string };
  small?: string;
  /** Publik's own line at the bottom; "none" when something has ended */
  credit?: Exclude<Credit, "whole">;
  /** the small print under the card, as HTML and as text, instead of "Sent from" and the credit */
  foot?: string;
  footText?: string;
};

/** A short email that isn't an essay: a heading, a few lines, one button. */
export function noteLetter(note: Note): Letter {
  const { credit = "line" } = note;
  const line = credit === "line" ? creditLine() : null;
  const html = shell({
    title: note.subject,
    ...(note.picture && { picture: note.picture }),
    body: `${note.person ? person(note.person) : note.kicker ? kicker(esc(note.kicker)) : ""}
${title(note.title, note.said)}
${note.paragraphs.map((p, i) => `<p style="margin:${i === 0 ? 18 : 0}px 0 ${i === note.paragraphs.length - 1 ? 24 : 14}px;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.ink2};">${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
${(note.quotes ?? []).map((q, i) => `<div style="margin:${i === 0 && !note.paragraphs.length ? 28 : 0}px 0 26px;${note.said && !q.marked ? `padding:20px 0 0;border-top:1px solid ${C.line};` : ""}"><div style="margin:0 0 7px;font-family:${SANS};font-size:14px;line-height:1.45;color:${C.muted};">${esc(q.by)}</div><div style="font-family:${SERIF};font-size:20px;line-height:1.5;color:${C.ink2};">${q.marked ? `<span style="background:#E1E9F7;">${esc(q.text)}</span>` : esc(q.text).replace(/\n/g, "<br>")}</div></div>`).join("\n")}
${note.said && !note.paragraphs.length && !note.quotes?.length ? `<div style="height:26px;line-height:26px;font-size:0;">&nbsp;</div>` : ""}
${note.button ? `<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:2px 0 24px;"><tr><td bgcolor="${C.ink}" style="background:${C.ink};border-radius:12px;"><a href="${esc(note.button.url)}" style="display:inline-block;padding:0 24px;font-family:${SANS};font-size:16px;font-weight:500;line-height:46px;color:${C.paper};text-decoration:none;">${esc(note.button.label)}</a></td></tr></table>` : ""}
${note.small ? `<p style="margin:0 0 16px;font-family:${SANS};font-size:14px;line-height:1.55;color:${C.muted};">${esc(note.small).replace(/\n/g, "<br>")}</p>` : ""}`,
    footer: note.foot ?? `Sent from <a href="${esc(siteOrigin())}/" style="color:${C.muted};text-decoration:underline;">${esc(siteHost())}</a>${line ? ` ${line}` : "."}`,
  });
  const text = [note.person && `${note.person.name}\n${note.person.line}`, note.title, ...note.paragraphs, ...(note.quotes ?? []).map((q) => `${q.by}:\n${q.text}`), note.button && `${note.button.label}:\n${note.button.url}`, note.small, note.footText ?? creditText(credit)].filter(Boolean).join("\n\n") + "\n";
  return { subject: note.subject, html, text };
}

/** "Confirm your subscription": the one email an unconfirmed address ever gets. */
export function confirmLetter(confirmToken: string): Letter {
  const name = getProfile().name;
  return noteLetter({
    subject: `Confirm your subscription to ${name}`,
    kicker: "Essays by email",
    title: "Confirm your subscription",
    paragraphs: [`You signed up at ${siteHost()} to get ${name}’s essays by email. Confirm it here, and new essays and newsletters come to this address as they’re published.`],
    button: { label: "Confirm subscription", url: `${siteOrigin()}/email/confirm/${confirmToken}` },
    small: "If you didn’t sign up, ignore this email. You won’t get another.",
  });
}

/** Sent when she connects Lettermint in Settings, to show that it works. */
export function testLetter(): Letter {
  return noteLetter({
    subject: "Your Publik can send email",
    kicker: "Essays by email",
    title: "It works.",
    paragraphs: ["This email came from your Publik, through your own Lettermint account. Your essays will reach readers the same way."],
    button: { label: "See your sign-up page", url: `${siteOrigin()}/follow` },
  });
}
