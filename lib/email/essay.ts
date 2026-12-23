/**
 * An essay as an email, in the design she chose (lib/email/design), light
 * and dark. Tables and inline styles, because Gmail and Outlook need them;
 * what only some apps can do (web fonts, dark, smaller on a phone) is in the
 * style block. No pixel, no rewritten links: nothing tells her or us who
 * opened it.
 */
import sanitizeHtml from "sanitize-html";
import { absoluteArticleHtml, listPublicArticles, readingMinutes, textFromHtml, wholeHtml, type ArticleRow } from "@/lib/articles";
import { replyTo, siteHost, siteOrigin } from "@/lib/email/config";
import { TINTS, type EmailDesign } from "@/lib/email/design";
import { esc, MONO, SANS, SERIF, type Letter } from "@/lib/email/letter";
import { cleanOwnHtml, fillOwnHtml } from "@/lib/email/own-html";
import { ownHtml, savedDesign } from "@/lib/email/saved-design";
import { getProfile } from "@/lib/profile";
import { euros, supportOpen, supportSettings } from "@/lib/support/config";
import { withoutSupportersLine } from "@/lib/supporters-line";

const LIGHT = { page: "#FFFFFF", card: "#FFFFFF", ink: "#0F1D36", text: "#2E3A52", muted: "#5F6677", soft: "#F2EFE9", line: "#E3DED4", button: "#0F1D36", onButton: "#FFFFFF" };
const DARK = { page: "#1A1917", card: "#242220", ink: "#F3F0E9", text: "#D9D4C9", muted: "#A9A397", soft: "#34302A", line: "#45413A", button: "#F3F0E9", onButton: "#1A1917" };
/** the text's width on a computer: the 612 px column less the card's padding */
const WIDTH = 532;
const CREDIT_URL = "https://publik.social";

/** stands in for each reader's own unsubscribe address until the email is sent */
const LEAVE = "{{publik:leave}}";
export const withLeaveLink = (content: string, url: string) => content.replaceAll(LEAVE, url);

/** Her uploads come at the size an email shows them (app/api/media/[id]/email). */
const emailPicture = (src: string) => src.replace(/(\/api\/media\/[A-Za-z0-9_-]+)$/, "$1/email");

const PICTURE = "display:block;width:100%;max-width:100%;height:auto;border:0;";
const table = (inside: string, style = "", rest = "") =>
  `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"${rest}${style && ` style="${style}"`}>${inside}</table>`;

/** Colours get a class as well as a style, so that dark mode can change them. */
function kit({ lettering }: EmailDesign) {
  const reading = lettering === "serif" ? SERIF : SANS;
  const size = lettering === "serif" ? 18 : 16;
  const display = lettering === "serif" ? `font-family:${SERIF};font-weight:400;letter-spacing:-0.022em;` : `font-family:${SANS};font-weight:600;letter-spacing:-0.028em;`;
  const text = `font-family:${reading};font-size:${size}px;line-height:1.62;color:${LIGHT.text};`;
  return { reading, size, display, text };
}
type Kit = ReturnType<typeof kit>;

/** The essay's own (already sanitized) HTML with the look written onto each tag. */
function styledBody(html: string, { text, display }: Kit, centred: boolean): string {
  const heading = (size: number) => `margin:32px 0 12px;${display}font-size:${size}px;line-height:1.25;color:${LIGHT.ink};`;
  const styles: Record<string, string> = {
    p: `margin:0 0 20px;${text}`,
    h2: heading(27),
    h3: heading(22),
    h4: heading(19),
    a: "color:inherit;text-decoration:underline;",
    ul: `margin:0 0 20px;padding:0 0 0 24px;${text}`,
    ol: `margin:0 0 20px;padding:0 0 0 24px;${text}`,
    li: `margin:0 0 8px;${text}`,
    hr: `margin:32px 0;border:0;border-top:1px solid ${LIGHT.line};`,
    pre: `margin:0 0 20px;padding:14px 16px;background:${LIGHT.soft};border-radius:12px;font-family:${MONO};font-size:14px;line-height:1.5;color:${LIGHT.ink};white-space:pre-wrap;word-break:break-word;`,
    code: `font-family:${MONO};font-size:0.88em;`,
    figure: "margin:28px 0;",
    figcaption: `margin:8px 0 0;font-family:${SANS};font-size:13px;line-height:1.5;color:${LIGHT.muted};`,
    img: `${PICTURE}border-radius:14px;`,
  };
  const quote = `margin:0 0 20px;padding:0 0 0 18px;border-left:3px solid ${LIGHT.line};${text}`;
  const pull = `margin:34px 0;padding:0;${centred ? "text-align:center;" : ""}${display}font-size:29px;line-height:1.24;color:${LIGHT.ink};`;
  const styled = (tagName: string, attribs: Record<string, string>) => {
    const style = tagName === "blockquote" ? (attribs["data-pull"] ? pull : quote) : styles[tagName];
    const next: Record<string, string> = { ...attribs, ...(style && { style }), ...(attribs["data-pull"] && { class: "i" }) };
    delete next["data-pull"];
    delete next["data-size"];
    // Outlook on Windows ignores CSS widths on pictures
    if (tagName === "img") Object.assign(next, { src: emailPicture(attribs.src ?? ""), width: String(WIDTH), alt: attribs.alt ?? "" });
    return { tagName, attribs: next };
  };
  const out = sanitizeHtml(html, {
    allowedTags: ["br", "strong", "em", "s", "u", "blockquote", ...Object.keys(styles)],
    allowedAttributes: { "*": ["style"], blockquote: ["class"], a: ["href", "rel"], img: ["src", "alt", "title", "width"], ol: ["start"] },
    transformTags: { "*": styled },
  });
  // paragraphs inside a pull quote take the quote's size, not the text's
  return out.replace(/<blockquote style="margin:34px[^>]*>[\s\S]*?<\/blockquote>/g, (whole) =>
    whole.replace(/<p style="[^"]*">/g, '<p class="i" style="margin:0 0 8px;font:inherit;color:inherit;">'),
  );
}

const button = (label: string, url: string, main = true) =>
  `<a class="${main ? "b" : "s i"}" href="${esc(url)}" style="display:inline-block;margin:0 8px 10px 0;padding:0 20px;background:${main ? LIGHT.button : LIGHT.soft};border-radius:12px;font-family:${SANS};font-size:15px;font-weight:500;line-height:44px;color:${main ? LIGHT.onButton : LIGHT.ink};text-decoration:none;">${esc(label)}</a>`;

/** Under the opening, for readers who don't support her yet. */
function restNote(name: string, url: string): { html: string; text: string } {
  const first = name.split(/\s+/)[0];
  const how = supportOpen()
    ? `Support ${first} from ${euros(supportSettings().amounts[0] * 100)} a month and read this and every other essay. Already a supporter? Sign in on the page.`
    : "Already a supporter? Sign in on the page.";
  return {
    html: table(
      `<tr><td class="s" bgcolor="${LIGHT.soft}" style="background:${LIGHT.soft};border-radius:18px;padding:22px 24px 14px;">
<div class="i" style="margin:0 0 8px;font-family:${SERIF};font-size:24px;line-height:1.2;letter-spacing:-0.01em;color:${LIGHT.ink};">The rest is for supporters.</div>
<div class="t" style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:1.55;color:${LIGHT.text};">${esc(how)}</div>
${button("Read on", url)}
</td></tr>`,
      "margin:8px 0 22px;",
    ),
    text: `The rest is for supporters. ${how}\n\nRead on: ${url}`,
  };
}

function page({ title, preview, tint, outer, body }: { title: string; preview: string; tint: { light: string; dark: string }; outer: "tint" | "page"; body: string }): string {
  const origin = siteOrigin();
  const ground = outer === "tint" ? tint : { light: LIGHT.page, dark: DARK.page };
  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media screen{
@font-face{font-family:'Newsreader';font-style:normal;font-weight:200 800;src:url(${origin}/fonts/Newsreader-latin.woff2) format('woff2');}
@font-face{font-family:'Newsreader';font-style:italic;font-weight:200 800;src:url(${origin}/fonts/Newsreader-Italic-latin.woff2) format('woff2');}
@font-face{font-family:'Geist';font-style:normal;font-weight:100 900;src:url(${origin}/fonts/Geist-latin.woff2) format('woff2');}
}
body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
@media (max-width:640px){.pad{padding-left:20px !important;padding-right:20px !important;}.side{padding-left:8px !important;padding-right:8px !important;}.h{font-size:33px !important;}.n{font-size:31px !important;}}
@media (prefers-color-scheme:dark){
.g{background:${ground.dark} !important;}.c{background:${DARK.card} !important;border-color:${tint === TINTS.white ? DARK.line : DARK.card} !important;}.k{background:${tint === TINTS.white ? DARK.card : tint.dark} !important;}
.i,.e h2,.e h3,.e h4{color:${DARK.ink} !important;}.t,.e p,.e ul,.e ol,.e li,.e blockquote{color:${DARK.text} !important;}.e blockquote.i,.e blockquote.i p{color:${DARK.ink} !important;}.m,.m a,.e figcaption{color:${DARK.muted} !important;}
.l,.e hr,.e blockquote{border-color:${DARK.line} !important;}.s,.e pre{background:${DARK.soft} !important;}.e pre{color:${DARK.ink} !important;}.b{background:${DARK.button} !important;color:${DARK.onButton} !important;}
}
</style>
</head>
<body class="g" style="margin:0;padding:0;background:${ground.light};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${esc(preview)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>
${table(
  `<tr><td align="center" style="padding:32px 12px 44px;">
<!--[if mso]><table role="presentation" width="612" align="center" border="0" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
${table(body, "max-width:612px;margin:0 auto;")}
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>`,
  `background:${ground.light};`,
  ` class="g" bgcolor="${ground.light}"`,
)}
</body>
</html>`;
}

const longDate = (iso: string | null) => new Date(iso ?? Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** Two essays to go on with. */
const earlier = (article: ArticleRow) => listPublicArticles(3).filter((a) => a.id !== article.id && (!article.published_at || a.published_at! < article.published_at)).slice(0, 2);

/** An essay: all of it, or its opening when it's for supporters and `whole` is false. The unsubscribe address is filled in per reader (withLeaveLink). */
export function essayLetter(article: ArticleRow, whole: boolean, design: EmailDesign = savedDesign(), html = ownHtml()): Letter {
  const origin = siteOrigin();
  const url = article.slug ? `${origin}/a/${article.slug}` : `${origin}/`;
  const profile = getProfile();
  const { name } = profile;
  const body = absoluteArticleHtml(withoutSupportersLine(whole ? wholeHtml(article) : article.content_html), origin);
  const rest = !whole && article.rest_html != null ? restNote(name, `${url}#rest`) : null;
  const plain = textFromHtml(body);
  const answer = replyTo();
  const support = supportOpen() ? { label: `Support ${name}`, url: `${origin}/support` } : null;
  const why = `You get this because you subscribe to ${name}’s essays from ${siteHost()}.`;
  const replies = answer ? "Reply to this email to answer." : "Replies to this address aren’t read.";
  const own = design.look === "own" ? cleanOwnHtml(html) : null;
  const credit = design.credit && !own?.usable;

  const text = [
    article.title,
    article.subtitle,
    `Read on the web: ${url}`,
    plain,
    rest?.text,
    own?.usable ? null : design.signOff && `${design.signOff}\n${name}`,
    `—\n${why} ${replies}${support ? `\n${support.label}: ${support.url}` : ""}\nUnsubscribe: ${LEAVE}${credit ? `\n\nSent with Publik: ${CREDIT_URL}` : ""}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const cover = article.cover_media_id ? emailPicture(`${origin}/api/media/${article.cover_media_id}`) : null;
  const letter = (made: string): Letter => ({ subject: article.title, html: made, text });

  if (own?.usable) {
    // her page sets the look: the essay's tags come bare, and pictures only get a size
    const picture = `${PICTURE}max-width:100%;`;
    const bare = body
      .replace(/<img([^>]*?)src="([^"]*)"/g, (_, before: string, src: string) => `<img${before}src="${emailPicture(src)}" width="560" style="${picture}"`)
      .replace(/ data-(?:pull|size)="[^"]*"/g, "");
    return letter(
      fillOwnHtml(
        own.html,
        {
          essay: bare + (rest?.html ?? ""),
          title: esc(article.title),
          subtitle: esc(article.subtitle ?? ""),
          cover: cover ? `<img src="${esc(cover)}" width="560" alt="" style="${picture}">` : "",
          name: esc(name),
          date: longDate(article.published_at),
          web_link: esc(url),
          unsubscribe_link: LEAVE,
        },
        origin,
        `<div style="padding:20px;font-family:${SANS};font-size:13px;line-height:1.6;color:#5F6677;text-align:center;">${esc(why)}<br><a href="${LEAVE}" style="color:inherit;">Unsubscribe</a></div>`,
      ),
    );
  }

  const look = design.look === "own" ? "journal" : design.look;
  const tint = TINTS[design.tint];
  const type = kit(design);
  const centred = look === "journal";
  const align = centred ? "text-align:center;" : "";
  const link = (label: string, to: string, colour: string = LIGHT.muted) => `<a href="${esc(to)}" style="color:${colour};text-decoration:underline;">${esc(label)}</a>`;
  const small = `font-family:${SANS};font-size:14px;line-height:1.6;color:${LIGHT.muted};`;
  const minutes = readingMinutes(wholeHtml(article));

  const title = (size: number) =>
    `<h1 class="i h" style="margin:0;${type.display}font-size:${size}px;line-height:1.08;text-wrap:balance;${align}color:${LIGHT.ink};">${esc(article.title)}</h1>` +
    (article.subtitle ? `<div class="t" style="margin:12px 0 0;font-family:${type.reading};font-size:${type.size + 2}px;line-height:1.4;${align}color:${LIGHT.text};">${esc(article.subtitle)}</div>` : "");
  const picture = (margin: string) => (cover ? `<img src="${esc(cover)}" width="${WIDTH}" alt="" style="${PICTURE}border-radius:16px;margin:${margin};">` : "");
  // an arch, like everywhere in Publik
  const face = (width: number) =>
    profile.avatarUrl?.startsWith("/api/media/")
      ? `<img src="${esc(emailPicture(origin + profile.avatarUrl))}" width="${width}" height="${Math.round(width * 1.16)}" alt="" style="display:block;border:0;width:${width}px;height:${Math.round(width * 1.16)}px;object-fit:cover;border-radius:${width / 2}px ${width / 2}px 6px 6px;">`
      : "";
  const beside = (left: string, right: string) => table(`<tr>${left && `<td width="1" valign="top" style="padding:0 14px 0 0;">${left}</td>`}<td valign="middle">${right}</td></tr>`);

  const words = `<div class="e">${styledBody(body, type, centred)}</div>${rest?.html ?? ""}`;
  const signOff = design.signOff
    ? beside(
        face(48),
        `<div class="t" style="${type.text}">${esc(design.signOff).replace(/\n/g, "<br>")}</div><div class="i" style="margin:4px 0 0;font-family:${SERIF};font-style:italic;font-size:24px;line-height:1.3;color:${LIGHT.ink};">${esc(name.split(/\s+/)[0])}</div>`,
      )
    : "";
  const answers = `${answer ? button("Reply", `mailto:${answer}?subject=${encodeURIComponent(`Re: ${article.title}`)}`) : ""}${rest ? "" : button("Read on the web", url, !answer)}`;
  const more = earlier(article);
  const end = `<div class="l" style="margin:34px 0 0;padding:28px 0 0;border-top:1px solid ${LIGHT.line};">${signOff}${answers && `<div style="padding:${signOff ? 20 : 0}px 0 0;">${answers}</div>`}</div>${
    more.length
      ? `<div class="m" style="margin:20px 0 0;${small}">Earlier essays</div>${more
          .map((a) => `<div class="l" style="padding:12px 0;border-bottom:1px solid ${LIGHT.line};"><a class="i" href="${esc(`${origin}/a/${a.slug}`)}" style="${type.display}font-size:20px;line-height:1.3;color:${LIGHT.ink};text-decoration:none;">${esc(a.title)}</a></div>`)
          .join("")}`
      : ""
  }`;
  const footer = `<tr><td class="m side" style="padding:26px ${centred ? 8 : 40}px 0;${small}${align}">${esc(why)} ${replies}<br>${support ? `${link(support.label, support.url)} &middot; ` : ""}${link("Unsubscribe", LEAVE)}${
    credit ? `<br><br>Sent with ${link("Publik", CREDIT_URL)}` : ""
  }</td></tr>`;

  const layouts = {
    journal: () =>
      `<tr><td align="center" style="padding:0 8px 26px;"><a class="i n" href="${esc(origin)}/" style="${type.display}font-size:38px;line-height:1.15;color:${LIGHT.ink};text-decoration:none;">${esc(name)}</a><div class="m" style="margin:4px 0 0;${small}">${longDate(article.published_at)}</div></td></tr>
<tr><td class="c pad" bgcolor="${LIGHT.card}" style="background:${LIGHT.card};border:1px solid ${tint === TINTS.white ? LIGHT.line : LIGHT.card};border-radius:26px;padding:42px 39px 30px;">
${title(42)}
<div class="m" style="margin:14px 0 30px;${small}${align}">${minutes} min &middot; ${link("Read on the web", url)}</div>
${picture("0 0 30px")}
${words}${end}
</td></tr>${footer}`,
    letter: () =>
      `<tr><td class="side" style="padding:0 40px;">
${beside(face(40), `<a class="i" href="${esc(origin)}/" style="font-family:${SANS};font-size:15px;font-weight:500;line-height:1.5;color:${LIGHT.ink};text-decoration:none;">${esc(name)}</a><div class="m" style="${small}">${longDate(article.published_at)} &middot; ${link("Read on the web", url)}</div>`)}
<div style="height:34px;line-height:34px;font-size:0;">&nbsp;</div>
${title(38)}
<div style="height:26px;line-height:26px;font-size:0;">&nbsp;</div>
${words}${picture("8px 0 0")}${end}
</td></tr>${footer}`,
    cover: () => {
      const ground = tint === TINTS.white ? "#F3F2F0" : tint.light;
      return `<tr><td class="k pad" bgcolor="${ground}" style="background:${ground};border-radius:26px;padding:28px 40px ${cover ? 32 : 40}px;">
${table(`<tr><td><a class="i" href="${esc(origin)}/" style="font-family:${SANS};font-size:15px;font-weight:500;color:${LIGHT.ink};text-decoration:none;">${esc(name)}</a></td><td align="right" class="i" style="font-family:${SANS};font-size:14px;color:${LIGHT.ink};">${link("Read on the web", url, "inherit")}</td></tr>`)}
<div style="height:48px;line-height:48px;font-size:0;">&nbsp;</div>
${title(46)}${picture("28px 0 0")}
</td></tr>
<tr><td class="side" style="padding:32px 40px 0;">${words}${end}</td></tr>${footer}`;
    },
  };
  return letter(page({ title: article.title, preview: article.subtitle ?? plain.slice(0, 140), tint, outer: look === "journal" ? "tint" : "page", body: layouts[look]() }));
}
