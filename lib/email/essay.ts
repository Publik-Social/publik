/**
 * An essay as an email, in the design she chose (lib/email/design), light
 * and dark. Tables and inline styles, because Gmail and Outlook need them;
 * what only some apps can do (web fonts, dark, smaller on a phone) is in the
 * style block. No pixel, no rewritten links: nothing tells her or us who
 * opened it.
 *
 * The rules the designs follow: the title is the loudest thing and all else
 * is quiet; one left edge; space separates, not lines or boxes; everything is
 * said once; about 65 characters a line.
 */
import sanitizeHtml from "sanitize-html";
import { eventCards } from "@/lib/email/event-card";
import { absoluteArticleHtml, isNewsletter, listPublicArticles, openingLine, readingMinutes, textFromHtml, wholeHtml, type ArticleRow } from "@/lib/articles";
import { replyTo, siteHost, siteOrigin } from "@/lib/email/config";
import { TINTS, type EmailDesign } from "@/lib/email/design";
import { esc, MONO, SANS, SERIF, type Letter } from "@/lib/email/letter";
import { kit, LIGHT, PICTURE, table, WIDTH, type Kit } from "@/lib/email/look";
import { picksAfter, picksInEmail, picksInText } from "@/lib/email/picks";
import { creditHtml, creditText } from "@/lib/email/credit";
import { cleanOwnHtml, fillOwnHtml, takesPicks } from "@/lib/email/own-html";
import { ownHtml, savedDesign } from "@/lib/email/saved-design";
import { openingFootnotes, splitNotes, withFootnotes } from "@/lib/footnotes";
import { shownPicks } from "@/lib/picks";
import { getProfile } from "@/lib/profile";
import { euros, supportOpen, supportSettings } from "@/lib/support/config";
import { withoutSupportersLine } from "@/lib/supporters-line";

const DARK = { page: "#1A1917", card: "#242220", ink: "#F3F0E9", text: "#D9D4C9", muted: "#A9A397", soft: "#34302A", line: "#45413A", button: "#F3F0E9", onButton: "#1A1917" };

/** stands in for each reader's own unsubscribe address until the email is sent */
const LEAVE = "{{publik:leave}}";
export const withLeaveLink = (content: string, url: string) => content.replaceAll(LEAVE, url);

/** Her uploads come at the size an email shows them (app/api/media/[id]/email). */
/** A tint over a large area, halfway to white: enough to see the page's edge. */
const softer = (hex: string) => `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

/** One break where the writer (or an import) left several in a row, and none at the very start or end. */
const tidyBreaks = (html: string) =>
  html
    .replace(/(<hr\s*\/?>\s*){2,}/g, "<hr />")
    .replace(/^\s*<hr\s*\/?>/, "")
    .replace(/<hr\s*\/?>\s*$/, "");

const emailPicture = (src: string) => src.replace(/(\/api\/media\/[A-Za-z0-9_-]+)$/, "$1/email");

/** The essay's own (already sanitized) HTML with the look written onto each tag. Colours get a class as well as a style, so that dark mode can change them. */
function styledBody(html: string, { text, display, size }: Kit): string {
  const heading = (size: number) => `margin:32px 0 12px;${display}font-size:${size}px;line-height:1.25;color:${LIGHT.ink};`;
  const styles: Record<string, string> = {
    p: `margin:0 0 17px;${text}`,
    h2: heading(27),
    h3: heading(22),
    h4: heading(19),
    a: "color:inherit;text-decoration:underline;",
    ul: `margin:0 0 17px;padding:0 0 0 24px;${text}`,
    ol: `margin:0 0 17px;padding:0 0 0 24px;${text}`,
    li: `margin:0 0 5px;${text}`,
    hr: `width:56px;margin:30px auto 30px 0;border:0;border-top:1px solid ${LIGHT.muted};`,
    pre: `margin:0 0 20px;padding:14px 16px;background:${LIGHT.soft};border-radius:12px;font-family:${MONO};font-size:14px;line-height:1.5;color:${LIGHT.ink};white-space:pre-wrap;word-break:break-word;`,
    code: `font-family:${MONO};font-size:0.88em;`,
    sup: `font-family:${SANS};font-size:0.66em;line-height:0;vertical-align:super;`,
    figure: "margin:26px 0;",
    figcaption: `margin:8px 0 0;font-family:${SANS};font-size:13px;line-height:1.5;color:${LIGHT.muted};`,
    img: `${PICTURE}border-radius:14px;`,
  };
  const quote = `margin:0 0 17px;padding:0 24px;${text}`;
  const pull = `margin:34px 0;padding:0;${display}font-size:29px;line-height:1.24;color:${LIGHT.ink};`;
  const styled = (tagName: string, attribs: Record<string, string>) => {
    const style = tagName === "blockquote" ? (attribs["data-pull"] ? pull : quote) : styles[tagName];
    const next: Record<string, string> = { ...attribs, ...(style && { style }), ...(attribs["data-pull"] && { class: "i" }) };
    delete next["data-pull"];
    delete next["data-size"];
    // Outlook on Windows ignores CSS widths on pictures
    if (tagName === "img") Object.assign(next, { src: emailPicture(attribs.src ?? ""), width: String(WIDTH), alt: attribs.alt ?? "" });
    return { tagName, attribs: next };
  };
  const out = sanitizeHtml(tidyBreaks(html), {
    allowedTags: ["br", "strong", "em", "s", "u", "blockquote", ...Object.keys(styles)],
    allowedAttributes: { "*": ["style"], blockquote: ["class"], a: ["href", "rel"], img: ["src", "alt", "title", "width"], ol: ["start"] },
    transformTags: { "*": styled },
  });
  return out
    // a list is one thing: its points stand closer together than paragraphs do
    .replace(/(<li style="[^"]*">\s*<p style=")margin:0 0 17px;/g, "$1margin:0;")
    // a quotation is set in from both sides and a touch smaller, which is enough to tell it apart
    .replace(/<blockquote style="margin:0 0 17px[^>]*>[\s\S]*?<\/blockquote>/g, (whole) => whole.replaceAll(`font-size:${size}px`, `font-size:${size - 1}px`))
    // paragraphs inside a pull quote take the quote's size, not the text's
    .replace(/<blockquote style="margin:34px[^>]*>[\s\S]*?<\/blockquote>/g, (whole) =>
    whole.replace(/<p style="[^"]*">/g, '<p class="i" style="margin:0 0 8px;font:inherit;color:inherit;">'),
  );
}

/** The essay, with its footnotes smaller and under a line of their own. */
function essayBody(html: string, type: Kit): string {
  const [text, notes, after] = splitNotes(html);
  if (!notes) return styledBody(html, type);
  const small = { ...type, size: 14, text: `font-family:${SANS};font-size:14px;line-height:1.5;color:${LIGHT.text};` };
  return `${styledBody(text, type)}<div class="n" style="margin:30px 0 0;padding:18px 0 0;border-top:1px solid ${LIGHT.line};word-break:break-word;">${styledBody(notes, small)}</div>${after && styledBody(after, type)}`;
}

/** Footnote numbers lead to the notes on the web page: links within an email don't work in every app. */
function footnoted(article: ArticleRow, body: string, whole: boolean, origin: string, page: string): string {
  return whole || article.rest_html == null ? withFootnotes(body, { page }) : openingFootnotes(body, absoluteArticleHtml(article.rest_html, origin), { page });
}

const button = (label: string, url: string, main = true) =>
  `<a class="${main ? "b" : "s i"}" href="${esc(url)}" style="display:inline-block;margin:0 8px 10px 0;padding:0 20px;background:${main ? LIGHT.button : LIGHT.soft};border-radius:12px;font-family:${SANS};font-size:15px;font-weight:500;line-height:44px;color:${main ? LIGHT.onButton : LIGHT.ink};text-decoration:none;">${esc(label)}</a>`;

/** Under the opening, for readers who don't support her yet. */
function restNote(name: string, url: string): { html: string; text: string } {
  const first = name.split(/\s+/)[0];
  const how = supportOpen()
    ? `Support ${first} from ${euros(supportSettings().amounts[0] * 100)} a month and get every essay in full, here in your inbox. Already a supporter with another address? Sign in on the page.`
    : "Supporters get all of it, here in their inbox. Already a supporter with another address? Sign in on the page.";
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
  const ground = outer === "tint" ? { light: softer(tint.light), dark: tint.dark } : { light: LIGHT.page, dark: DARK.page };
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
@media (max-width:640px){.pad{padding-left:20px !important;padding-right:20px !important;}.side{padding-left:8px !important;padding-right:8px !important;}.h{font-size:36px !important;}.edge{padding:20px 6px 32px !important;}}
@media (prefers-color-scheme:dark){.v{color:#9DB7EC !important;}.q{background:#2A3A5C !important;color:${DARK.text} !important;}
.g{background:${ground.dark} !important;}.c{background:${DARK.card} !important;border-color:${tint === TINTS.white ? DARK.line : DARK.card} !important;}.k{background:${tint === TINTS.white ? DARK.card : tint.dark} !important;}
.i,.e h2,.e h3,.e h4{color:${DARK.ink} !important;}.t,.e p,.e ul,.e ol,.e li,.e blockquote{color:${DARK.text} !important;}.e blockquote.i,.e blockquote.i p{color:${DARK.ink} !important;}.m,.m a,.e figcaption{color:${DARK.muted} !important;}
.n{border-color:${DARK.line} !important;}.e hr{border-color:${DARK.muted} !important;}.s,.e pre{background:${DARK.soft} !important;}.e pre{color:${DARK.ink} !important;}.w{content:url(${origin}/email/publik-word-light.png);}.b{background:${DARK.button} !important;color:${DARK.onButton} !important;}
}
</style>
</head>
<body class="g" style="margin:0;padding:0;background:${ground.light};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${esc(preview)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>
${table(
  `<tr><td class="edge" align="center" style="padding:28px 12px 40px;">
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

/** What a letter to her readers holds; `dress` puts it in her design. */
type Parts = {
  title: string;
  subtitle: string | null;
  /** where it is on the web */
  url: string;
  date: string | null;
  /** the quiet line under the title, as HTML */
  facts: string;
  /** what an inbox shows beside the subject */
  preview: string;
  coverId: string | null;
  /** in one of our designs, and bare for her own HTML */
  words: string;
  bare: string;
  /** a newsletter's name stands larger than an essay's title; a welcome shows her face over it */
  larger?: boolean;
  portrait?: boolean;
  /** ends with the ways to comment and to send it on (lib/comments) */
  talk?: boolean;
  /** after the sign-off: picks, earlier essays */
  after?: string;
  more?: string;
  why: string;
};

const SMALL = `font-family:${SANS};font-size:14px;line-height:1.55;color:${LIGHT.muted};`;
const link = (label: string, to: string, colour: string = LIGHT.muted) => `<a href="${esc(to)}" style="color:${colour};text-decoration:underline;">${esc(label)}</a>`;

/** The small print of the version without HTML. */
function smallPrint(why: string): string {
  const support = supportOpen() ? `\nSupport ${getProfile().name}: ${siteOrigin()}/support` : "";
  return `—\n${why} ${replyTo() ? "Reply to this email to answer." : NO_REPLIES}${support}\nUnsubscribe: ${LEAVE}`;
}
const NO_REPLIES = "Replies to this address aren’t read.";

/** Anyone can open it, so anyone can comment on it or send it on. */
const talkable = (a: ArticleRow) => a.visibility === "public" && a.slug != null;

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
  // an essay is signed off, and then come the picks; a newsletter is its picks, so there the sign-off is last
  const picks = shownPicks(article.id);
  const newsletter = isNewsletter(article);
  const type = kit(design);
  const cards = eventCards(body);
  const plain = cards.inText(textFromHtml(cards.html));
  const noted = footnoted(article, cards.html, whole, origin, url);
  const why = `You get this because you subscribe to ${name}’s essays from ${siteHost()}.`;

  const text = [
    article.title,
    article.subtitle,
    `Read on the web: ${url}`,
    plain,
    rest?.text,
    newsletter && picksInText("", picks.items),
    signedOff(design, html),
    talkable(article) && `Comment: ${url}?do=comment\nSend to a friend: ${url}?do=send`,
    !newsletter && picks.items.length > 0 && picksInText(picks.heading, picks.items),
    smallPrint(why),
    creditText("whole", design),
  ]
    .filter(Boolean)
    .join("\n\n");
  const more = earlier(article);
  const listed = newsletter ? picksInEmail(picks.items, type) : "";
  const made = dress(design, html, {
    title: article.title,
    subtitle: article.subtitle,
    url,
    date: article.published_at,
    // when, how long and where else: one line, the same in every design
    facts: `${longDate(article.published_at)}${newsletter ? "" : ` &middot; ${readingMinutes(wholeHtml(article))} min`} &middot; ${link("Read on the web", url)}`,
    preview: article.subtitle ?? (plain || openingLine(article, 140)).slice(0, 140),
    coverId: article.cover_media_id,
    words: (noted ? `<div class="e">${cards.inEmail(essayBody(noted, type))}</div>` : "") + (rest?.html ?? "") + (listed && noted ? GAP : "") + listed,
    bare: cards.inEmail(bareBody(noted)) + (rest?.html ?? "") + listed,
    larger: newsletter,
    talk: talkable(article),
    after: !newsletter && picks.items.length ? picksAfter(picks.heading, picks.items, type) : "",
    more: more.length
      ? `<div class="m" style="margin:34px 0 0;${SMALL}">Earlier essays</div>${more
          .map(
            (a) =>
              `<div style="margin:9px 0 0;"><a class="i" href="${esc(`${origin}/a/${a.slug}`)}" style="font-family:${type.reading};font-size:${type.size}px;line-height:1.35;color:${LIGHT.ink};text-decoration:underline;">${esc(a.title)}</a><div class="m" style="${SMALL}">${a.subtitle ? `${esc(a.subtitle.trim().replace(/([^.?!…])$/, "$1."))} ` : ""}${longDate(a.published_at)}</div></div>`,
          )
          .join("")}`
      : "",
    why,
  });
  return { subject: article.title, html: made, text };
}

const GAP = `<div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>`;

/** Her own HTML signs off in its own words, so the text version leaves it out there. */
const signedOff = (design: EmailDesign, html: string): string =>
  !design.signOff || (design.look === "own" && cleanOwnHtml(html).usable) ? "" : `${design.signOff}\n${getProfile().name}`;

/** For her own HTML, which sets the look: the tags come bare, and pictures only get a size. */
const OWN_PICTURE = `${PICTURE}max-width:100%;`;
const bareBody = (html: string) =>
  html
    .replace(/<img([^>]*?)src="([^"]*)"/g, (_, before: string, src: string) => `<img${before}src="${emailPicture(src)}" width="560" style="${OWN_PICTURE}"`)
    .replace(/ data-(?:pull|size)="[^"]*"/g, "");

/** A letter in the design she chose, or in her own HTML. */
function dress(design: EmailDesign, html: string, { title: heading, subtitle, url, date, facts, preview, coverId, words, bare, after = "", more = "", talk = false, larger = false, portrait = false, why }: Parts): string {
  const origin = siteOrigin();
  const profile = getProfile();
  const { name } = profile;
  const type = kit(design);
  const answer = replyTo();
  const support = supportOpen() ? { label: `Support ${name}`, url: `${origin}/support` } : null;
  const own = design.look === "own" ? cleanOwnHtml(html) : null;
  const credit = creditHtml(design);
  const cover = coverId ? emailPicture(`${origin}/api/media/${coverId}`) : null;

  if (own?.usable) {
    return fillOwnHtml(
      own.html,
      {
        // without a place of their own they follow the essay
        essay: bare + (takesPicks(own.html) ? "" : after),
        picks: after,
        title: esc(heading),
        subtitle: esc(subtitle ?? ""),
        cover: cover ? `<img src="${esc(cover)}" width="560" alt="" style="${OWN_PICTURE}">` : "",
        name: esc(name),
        date: longDate(date),
        web_link: esc(url),
        unsubscribe_link: LEAVE,
      },
      origin,
      `<div style="padding:20px;font-family:${SANS};font-size:13px;line-height:1.6;color:#5F6677;text-align:center;">${esc(why)}<br><a href="${LEAVE}" style="color:inherit;">Unsubscribe</a></div>`,
      credit && `<div style="max-width:560px;margin:20px auto 0;padding:0 20px 30px;background:#FAF8F4;border-radius:20px;">${credit}</div>`,
    );
  }

  const look = design.look === "own" ? "journal" : design.look;
  const tint = TINTS[design.tint];
  const title = (size: number) =>
    (portrait && face(96) ? `${face(96)}<div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>` : "") +
    `<h1 class="i h" style="margin:0;${type.display}font-size:${size + (larger && heading.length <= 24 ? 14 : 0)}px;line-height:1.08;text-wrap:balance;color:${LIGHT.ink};">${esc(heading)}</h1>` +
    (subtitle ? `<div class="t" style="margin:10px 0 0;font-family:${type.reading};font-size:${type.size + 2}px;line-height:1.38;color:${LIGHT.text};">${esc(subtitle)}</div>` : "") +
    (facts && `<div class="m" style="margin:12px 0 0;${SMALL}">${facts}</div>`);
  const picture = (margin: string) => (cover ? `<img src="${esc(cover)}" width="${WIDTH}" alt="" style="${PICTURE}border-radius:16px;margin:${margin};">` : "");
  // an arch, like everywhere in Publik
  const face = (width: number) =>
    profile.avatarUrl?.startsWith("/api/media/")
      ? `<img src="${esc(emailPicture(origin + profile.avatarUrl))}?cut=face" width="${width}" height="${Math.round(width * 1.16)}" alt="" style="display:block;border:0;width:${width}px;height:${Math.round(width * 1.16)}px;object-fit:cover;border-radius:${width / 2}px ${width / 2}px 6px 6px;">`
      : "";
  const beside = (left: string, right: string) => table(`<tr>${left && `<td width="1" valign="top" style="padding:0 14px 0 0;">${left}</td>`}<td valign="middle">${right}</td></tr>`);

  const signOff = design.signOff
    ? beside(
        face(48),
        `<div class="t" style="${type.text}">${esc(design.signOff).replace(/\n/g, "<br>")}</div><div class="i" style="margin:4px 0 0;font-family:${SERIF};font-style:italic;font-size:24px;line-height:1.3;color:${LIGHT.ink};">${esc(name.split(/\s+/)[0])}</div>`,
      )
    : "";
  const first = name.split(/\s+/)[0];
  const end = `<div style="margin:32px 0 0;">${signOff}${
    answer ? `<div class="t" style="margin:${signOff ? 14 : 0}px 0 0;${type.text}">${link(`Reply to ${first}`, `mailto:${answer}?subject=${encodeURIComponent(`Re: ${heading}`)}`, "inherit")}, or just answer this email.</div>` : ""
  }${
    talk ? `<div class="t" style="margin:8px 0 0;${type.text}">${link("Comment on it", `${url}?do=comment`, "inherit")}, or ${link("send it to a friend", `${url}?do=send`, "inherit")}.</div>` : ""
  }</div>${after}${more}`;
  const footer = `<tr><td class="m ${look === "journal" ? "pad" : "side"}" style="padding:26px 40px 0;${SMALL}font-size:13px;">${esc(why)}${answer ? "" : ` ${NO_REPLIES}`}<br>${link("Unsubscribe", LEAVE)}${support ? ` &middot; ${link(support.label, support.url)}` : ""}${credit}</td></tr>`;

  const layouts = {
    journal: () =>
      `<tr><td class="pad" style="padding:0 40px 16px;"><a class="i" href="${esc(origin)}/" style="${type.display}font-size:24px;line-height:1.2;color:${LIGHT.ink};text-decoration:none;">${esc(name)}</a></td></tr>
<tr><td class="c pad" bgcolor="${LIGHT.card}" style="background:${LIGHT.card};border:1px solid ${tint === TINTS.white ? LIGHT.line : LIGHT.card};border-radius:26px;padding:38px 39px 34px;">
${title(42)}${picture("26px 0 0")}
<div style="height:26px;line-height:26px;font-size:0;">&nbsp;</div>
${words}${end}
</td></tr>${footer}`,
    letter: () =>
      `<tr><td class="side" style="padding:0 40px;">
${beside(face(40), `<a class="i" href="${esc(origin)}/" style="font-family:${SANS};font-size:15px;font-weight:500;line-height:1.5;color:${LIGHT.ink};text-decoration:none;">${esc(name)}</a>`)}
<div style="height:26px;line-height:26px;font-size:0;">&nbsp;</div>
${title(38)}
<div style="height:26px;line-height:26px;font-size:0;">&nbsp;</div>
${words}${picture("10px 0 0")}${end}
</td></tr>${footer}`,
    cover: () => {
      const ground = tint === TINTS.white ? "#F6F5F3" : softer(tint.light);
      return `<tr><td class="k pad" bgcolor="${ground}" style="background:${ground};border-radius:26px;padding:30px 40px 40px;">
<a class="i" href="${esc(origin)}/" style="font-family:${SANS};font-size:15px;font-weight:500;color:${LIGHT.ink};text-decoration:none;">${esc(name)}</a>
<div style="height:24px;line-height:24px;font-size:0;">&nbsp;</div>
${title(46)}${picture("26px 0 0")}
</td></tr>
<tr><td class="side" style="padding:28px 40px 0;">${words}${end}</td></tr>${footer}`;
    },
  };
  return page({ title: heading, preview, tint, outer: look === "journal" ? "tint" : "page", body: layouts[look]() });
}

/** The first email a new reader gets (lib/email/welcome): her words, a few essays to start with, and the sign-off last. */
export function welcomeLetter({ title, words, heading, essays }: { title: string; words: string; heading: string; essays: ArticleRow[] }, design: EmailDesign = savedDesign(), html = ownHtml()): Letter {
  const origin = siteOrigin();
  const { name } = getProfile();
  const type = kit(design);
  const why = `You get this because you signed up for ${name}’s essays at ${siteHost()}.`;
  const paragraphs = words.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const said = paragraphs.map((p) => `<p>${esc(p).replace(/\n/g, "<br />")}</p>`).join("");
  const page = (a: ArticleRow) => `${origin}/a/${a.slug}`;
  const about = (a: ArticleRow) => `${isNewsletter(a) ? "Newsletter" : `${readingMinutes(wholeHtml(a))} min`}${a.rest_html == null ? "" : ", for supporters"}`;
  // the first is the one to begin with: its picture as wide as the text
  const listed = essays.map((a, n) => {
    const large = n === 0;
    const text =
      `<a class="i" href="${esc(page(a))}" style="${type.display}font-size:${large ? 30 : 23}px;line-height:1.2;color:${LIGHT.ink};text-decoration:none;">${esc(a.title)}</a>` +
      (a.subtitle && (large || !a.cover_media_id) ? `<div class="t" style="margin:6px 0 0;${type.text}font-size:${type.size - 1}px;line-height:1.5;">${esc(a.subtitle)}</div>` : "") +
      `<div class="m" style="margin:6px 0 0;${SMALL}">${about(a)}</div>`;
    const src = a.cover_media_id && esc(emailPicture(`${origin}/api/media/${a.cover_media_id}`));
    if (large) return (src ? `<a href="${esc(page(a))}"><img src="${src}?cut=wide" width="${WIDTH}" alt="" style="${PICTURE}border-radius:16px;margin:0 0 16px;"></a>` : "") + text;
    const inside = src
      ? table(`<tr><td valign="middle">${text}</td><td width="88" valign="middle" style="padding:0 0 0 18px;"><a href="${esc(page(a))}"><img src="${src}?cut=square" width="88" height="88" alt="" style="display:block;border:0;width:88px;height:88px;border-radius:12px;"></a></td></tr>`)
      : text;
    return `<div class="n" style="margin:22px 0 0;padding:22px 0 0;border-top:1px solid ${LIGHT.line};">${inside}</div>`;
  });
  const list = listed.length ? `${said ? GAP : ""}${heading ? `<div class="m" style="margin:0 0 14px;${SMALL}">${esc(heading)}</div>` : ""}${listed.join("")}` : "";
  return {
    subject: title,
    html: dress(design, html, {
      title,
      subtitle: null,
      url: `${origin}/`,
      date: null,
      facts: "",
      portrait: true,
      preview: words.replace(/\s+/g, " ").trim().slice(0, 140),
      coverId: null,
      words: (said && `<div class="e">${styledBody(said, type)}</div>`) + list,
      bare: said + list,
      why,
    }),
    text: [
      title,
      ...paragraphs,
      essays.length > 0 && heading,
      ...essays.map((a) => [a.title, a.subtitle, page(a)].filter(Boolean).join("\n")),
      signedOff(design, html),
      smallPrint(why),
      creditText("whole", design),
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}
