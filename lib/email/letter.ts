/**
 * How her emails look: the essay page as an email. Warm paper, a white card
 * with rounded corners, Newsreader for headings and text, one blue kicker.
 * Tables and inline styles, because Gmail and Outlook need them; web fonts
 * load where the app allows and fall back to Georgia and Helvetica.
 * No pixel, no rewritten links: nothing tells her or us who opened it.
 */
import sanitizeHtml from "sanitize-html";
import { absoluteArticleHtml, readingMinutes, textFromHtml, wholeHtml, type ArticleRow } from "@/lib/articles";
import { replyTo, siteHost, siteOrigin } from "@/lib/email/config";
import { getProfile } from "@/lib/profile";
import { euros, supportOpen, supportSettings } from "@/lib/support/config";

export type Letter = { subject: string; html: string; text: string };

const C = { paper: "#FAF8F4", card: "#FFFFFF", ink: "#0F1D36", ink2: "#2E3A52", muted: "#5F6677", soft: "#F2EFE9", line: "#E6E2DA", blue: "#2B55A3" };
const SERIF = "'Newsreader', Georgia, 'Times New Roman', serif";
const SANS = "'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
/** the card's text width in the desktop layout */
const WIDTH = 536;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** stands in for each reader's own unsubscribe address until the email is sent */
const LEAVE = "{{publik:leave}}";
export const withLeaveLink = (content: string, url: string) => content.replaceAll(LEAVE, url);

const TEXT = `font-family:${SERIF};font-size:18px;line-height:1.6;color:${C.ink2};`;
const heading = (size: number) =>
  `margin:32px 0 12px;font-family:${SERIF};font-size:${size}px;font-weight:500;line-height:1.25;letter-spacing:-0.01em;color:${C.ink};`;

const STYLES: Record<string, string> = {
  p: `margin:0 0 20px;${TEXT}`,
  h2: heading(26),
  h3: heading(21),
  h4: heading(18),
  a: `color:${C.ink};text-decoration:underline;`,
  ul: `margin:0 0 20px;padding:0 0 0 24px;${TEXT}`,
  ol: `margin:0 0 20px;padding:0 0 0 24px;${TEXT}`,
  li: `margin:0 0 8px;${TEXT}`,
  hr: `margin:32px 0;border:0;border-top:1px solid ${C.line};`,
  pre: `margin:0 0 20px;padding:14px 16px;background:${C.soft};border-radius:12px;font-family:${MONO};font-size:14px;line-height:1.5;color:${C.ink};white-space:pre-wrap;word-break:break-word;`,
  code: `font-family:${MONO};font-size:0.88em;`,
  figure: "margin:28px 0;",
  figcaption: `margin:8px 0 0;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.muted};`,
  img: "display:block;width:100%;max-width:100%;height:auto;border:0;border-radius:12px;",
};
const QUOTE = `margin:0 0 20px;padding:0 0 0 18px;border-left:3px solid ${C.line};${TEXT}`;
const PULL = `margin:32px 0;padding:0;font-family:${SERIF};font-size:26px;line-height:1.3;letter-spacing:-0.01em;color:${C.ink};`;

/** Her uploads come at the size an email shows them (app/api/media/[id]/email). */
const emailPicture = (src: string) => src.replace(/(\/api\/media\/[A-Za-z0-9_-]+)$/, "$1/email");

/** The essay's own (already sanitized) HTML with the look written onto each tag. */
function styledBody(html: string): string {
  const styled = (tagName: string, attribs: Record<string, string>) => {
    const style = tagName === "blockquote" ? (attribs["data-pull"] ? PULL : QUOTE) : STYLES[tagName];
    const next: Record<string, string> = { ...attribs, ...(style && { style }) };
    delete next["data-pull"];
    delete next["data-size"];
    // Outlook on Windows ignores CSS widths on pictures
    if (tagName === "img") Object.assign(next, { src: emailPicture(attribs.src ?? ""), width: String(WIDTH), alt: attribs.alt ?? "" });
    return { tagName, attribs: next };
  };
  const out = sanitizeHtml(html, {
    allowedTags: ["br", "strong", "em", "s", "u", "blockquote", ...Object.keys(STYLES)],
    allowedAttributes: { "*": ["style"], a: ["href", "rel"], img: ["src", "alt", "title", "width"], ol: ["start"] },
    transformTags: { "*": styled },
  });
  // paragraphs inside a pull quote take the quote's size, not the text's
  return out.replace(/<blockquote style="margin:32px[^>]*>[\s\S]*?<\/blockquote>/g, (quote) =>
    quote.replace(/<p style="[^"]*">/g, '<p style="margin:0 0 8px;font:inherit;color:inherit;">'),
  );
}

/** `plain`: a short email needs neither web fonts nor blank padding after the preview, and spam filters like hidden characters least in a short one. */
function shell({ title, preview, body, footer, plain = false }: { title: string; preview: string; body: string; footer: string; plain?: boolean }): string {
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
${plain ? "" : `@media screen{
@font-face{font-family:'Newsreader';font-style:normal;font-weight:200 800;src:url(${origin}/fonts/Newsreader-latin.woff2) format('woff2');}
@font-face{font-family:'Newsreader';font-style:italic;font-weight:200 800;src:url(${origin}/fonts/Newsreader-Italic-latin.woff2) format('woff2');}
@font-face{font-family:'Geist';font-style:normal;font-weight:100 900;src:url(${origin}/fonts/Geist-latin.woff2) format('woff2');}
@font-face{font-family:'Geist Mono';font-style:normal;font-weight:100 900;src:url(${origin}/fonts/GeistMono-latin.woff2) format('woff2');}
}
`}body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
@media (max-width:640px){.card{padding:26px 20px 14px !important;border-radius:20px !important;}.title{font-size:32px !important;}}
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper};">
${plain ? "" : `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${esc(preview)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>
`}<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${C.paper}" style="background:${C.paper};">
<tr><td align="center" style="padding:28px 12px 40px;">
<!--[if mso]><table role="presentation" width="612" align="center" border="0" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width:612px;margin:0 auto;">
<tr><td style="padding:0 8px 16px;"><a href="${esc(origin)}/" style="font-family:${SERIF};font-size:24px;line-height:1.1;letter-spacing:-0.02em;color:${C.ink};text-decoration:none;">${esc(name)}</a></td></tr>
<tr><td class="card" bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:24px;padding:36px 37px 20px;">
${body}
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
const title = (text: string) =>
  `<h1 class="title" style="margin:0;font-family:${SERIF};font-size:40px;font-weight:400;line-height:1.08;letter-spacing:-0.025em;color:${C.ink};">${esc(text)}</h1>`;

/** Under the opening, for readers who don't support her yet. */
function restNote(name: string, url: string): { html: string; text: string } {
  const first = name.split(/\s+/)[0];
  const how = supportOpen()
    ? `Support ${first} from ${euros(supportSettings().amounts[0] * 100)} a month and read this and every other essay. Already a supporter? Sign in on the page.`
    : "Already a supporter? Sign in on the page.";
  return {
    html: `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin:8px 0 22px;"><tr><td bgcolor="${C.soft}" style="background:${C.soft};border-radius:18px;padding:22px 24px;">
<p style="margin:0 0 8px;font-family:${SERIF};font-size:24px;line-height:1.2;letter-spacing:-0.01em;color:${C.ink};">The rest is for supporters.</p>
<p style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:1.55;color:${C.ink2};">${esc(how)}</p>
${button("Read on", url)}
</td></tr></table>`,
    text: `The rest is for supporters. ${how}\n\nRead on: ${url}`,
  };
}

const button = (label: string, url: string) =>
  `<table role="presentation" border="0" cellpadding="0" cellspacing="0"><tr><td bgcolor="${C.ink}" style="background:${C.ink};border-radius:12px;"><a href="${esc(url)}" style="display:inline-block;padding:0 24px;font-family:${SANS};font-size:16px;font-weight:500;line-height:46px;color:${C.paper};text-decoration:none;">${esc(label)}</a></td></tr></table>`;

/** An essay: all of it, or its opening when it's for supporters and `whole` is false. The unsubscribe address is filled in per reader (withLeaveLink). */
export function essayLetter(article: ArticleRow, whole: boolean): Letter {
  const origin = siteOrigin();
  const url = `${origin}/a/${article.slug}`;
  const name = getProfile().name;
  const body = absoluteArticleHtml(whole ? wholeHtml(article) : article.content_html, origin);
  const rest = !whole && article.rest_html != null ? restNote(name, `${url}#rest`) : null;
  const plain = textFromHtml(body);
  const replies = replyTo() ? "Reply to this email to answer." : "Replies to this address aren’t read.";
  const support = supportOpen() ? { label: `Support ${name}`, url: `${origin}/support` } : null;
  const why = `You get this because you subscribe to ${name}’s essays from ${siteHost()}.`;

  const html = shell({
    title: article.title,
    preview: article.subtitle ?? plain.slice(0, 140),
    body: `${kicker(`Essay · ${readingMinutes(wholeHtml(article))} min · <a href="${esc(url)}" style="color:${C.blue};text-decoration:underline;">Read on the web</a>`)}
${title(article.title)}
${article.subtitle ? `<p style="margin:14px 0 0;font-family:${SERIF};font-size:20px;line-height:1.4;color:${C.ink2};">${esc(article.subtitle)}</p>` : ""}
<div style="margin:22px 0 26px;border-top:1px solid ${C.ink};font-size:0;line-height:0;">&nbsp;</div>
${article.cover_media_id ? `<img src="${esc(emailPicture(`${origin}/api/media/${article.cover_media_id}`))}" width="${WIDTH}" alt="" style="${STYLES.img}margin:0 0 28px;">` : ""}
${styledBody(body)}${rest?.html ?? ""}`,
    footer: `${esc(why)} ${replies}<br>${support ? `<a href="${esc(support.url)}" style="color:${C.muted};text-decoration:underline;">${esc(support.label)}</a> · ` : ""}<a href="${LEAVE}" style="color:${C.muted};text-decoration:underline;">Unsubscribe</a>`,
  });
  const text = [article.title, article.subtitle, `Read on the web: ${url}`, plain, rest?.text, `—\n${why} ${replies}${support ? `\n${support.label}: ${support.url}` : ""}\nUnsubscribe: ${LEAVE}`]
    .filter(Boolean)
    .join("\n\n");
  return { subject: article.title, html, text };
}

export type Note = {
  subject: string;
  kicker: string;
  title: string;
  /** plain text, one string per paragraph */
  paragraphs: string[];
  button?: { label: string; url: string };
  small?: string;
};

/** A short email that isn't an essay: a heading, a few lines, one button. */
export function noteLetter(note: Note): Letter {
  const html = shell({
    plain: true,
    title: note.subject,
    preview: note.paragraphs[0] ?? "",
    body: `${kicker(esc(note.kicker))}
${title(note.title)}
${note.paragraphs.map((p, i) => `<p style="margin:${i === 0 ? 18 : 0}px 0 ${i === note.paragraphs.length - 1 ? 22 : 14}px;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.ink2};">${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
${note.button ? `<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:0 0 22px;"><tr><td bgcolor="${C.ink}" style="background:${C.ink};border-radius:12px;"><a href="${esc(note.button.url)}" style="display:inline-block;padding:0 24px;font-family:${SANS};font-size:16px;font-weight:500;line-height:46px;color:${C.paper};text-decoration:none;">${esc(note.button.label)}</a></td></tr></table>` : ""}
${note.small ? `<p style="margin:0 0 16px;font-family:${SANS};font-size:14px;line-height:1.55;color:${C.muted};">${esc(note.small).replace(/\n/g, "<br>")}</p>` : ""}`,
    footer: `Sent from <a href="${esc(siteOrigin())}/" style="color:${C.muted};text-decoration:underline;">${esc(siteHost())}</a>.`,
  });
  const text = [note.title, ...note.paragraphs, note.button && `${note.button.label}:\n${note.button.url}`, note.small].filter(Boolean).join("\n\n") + "\n";
  return { subject: note.subject, html, text };
}

/** "Confirm your subscription": the one email an unconfirmed address ever gets. */
export function confirmLetter(confirmToken: string): Letter {
  const name = getProfile().name;
  return noteLetter({
    subject: `Confirm your subscription to ${name}`,
    kicker: "Essays by email",
    title: "Confirm your subscription",
    paragraphs: [`You signed up at ${siteHost()} to get ${name}’s essays by email. Confirm it here, and new essays come to this address as they’re published.`],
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
