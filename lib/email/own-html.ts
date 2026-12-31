/**
 * Her own HTML around an essay. She writes the page and puts markers such as
 * {{essay}} where Publik's words go.
 *
 * What readers get is always cleaned first: no scripts, forms or embeds
 * (email apps drop or distrust them), and nothing loaded from anywhere but
 * this Publik, so no one else learns who opened it. Without an unsubscribe
 * link of its own, it gets one.
 */
import sanitizeHtml from "sanitize-html";
import { MARKERS, type Finding, type Marker } from "@/lib/email/design";
import { fetchPicture } from "@/lib/importing/pictures";

const TAGS = (
  "html head body title meta style div span p br hr h1 h2 h3 h4 h5 h6 a img table thead tbody tfoot tr td th caption colgroup col ul ol li " +
  "strong b em i u s small sup sub blockquote pre code center font section article header footer main figure figcaption"
).split(" ");
const REMOVED = ["script", "noscript", "form", "input", "button", "textarea", "select", "iframe", "object", "embed", "video", "audio", "svg", "link", "base"];
const ANYWHERE = ["style", "class", "id", "align", "valign", "width", "height", "bgcolor", "dir", "lang", "role", "title", "aria-hidden", "aria-label"];

const OWN_PICTURE = /^\/api\/media\/[A-Za-z0-9_-]{1,64}$/;
const isOutside = (src: string) => /^(https?:)?\/\//i.test(src.trim());
/** Gmail cuts an email off here, and the end is where the unsubscribe link is */
const GMAIL_BYTES = 102_000;
const MAX_PICTURES = 20;

const marker = (name: string) => new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`);
const LEAVE_LINK = /href\s*=\s*["']?\s*\{\{\s*unsubscribe_link\s*\}\}/i;
const EVERY_MARKER = /\{\{\s*([a-z_ -]+?)\s*\}\}/gi;

/** CSS that fetches nothing. An escaped letter could hide an address, so escapes go too. */
function cleanCss(css: string): { css: string; changed: boolean } {
  const out = css
    .replace(/\\/g, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/(?:-webkit-)?image-set\([^)]*\)+/gi, "none")
    .replace(/url\([^)]*\)/gi, "none");
  return { css: out, changed: /@import|image-set\(|url\(/i.test(css) };
}

type Cleaned = { html: string; findings: Finding[]; usable: boolean };

/** Pictures she links to elsewhere, each once. */
function outsidePictures(raw: string): string[] {
  const found = new Set<string>();
  sanitizeHtml(raw, {
    allowedTags: ["img"],
    allowedAttributes: { img: ["src"] },
    transformTags: {
      img: (tagName, attribs) => {
        if (isOutside(attribs.src ?? "") && !isTracker(attribs)) found.add(attribs.src.trim());
        return { tagName, attribs };
      },
    },
  });
  return [...found];
}

const isTracker = (a: Record<string, string>) =>
  [a.width, a.height].some((v) => /^\s*[01](px)?\s*$/.test(v ?? "")) || /(?:^|[;\s])(?:width|height)\s*:\s*[01](?:px)?\s*(?:;|!|$)/i.test(a.style ?? "");

/** Her template made safe to send, and what she should know about it. */
export function cleanOwnHtml(raw: string): Cleaned {
  const findings: Finding[] = [];
  const say = (kind: Finding["kind"], text: string) => findings.push({ kind, text });
  let removed = 0;
  let trackers = 0;
  let remoteCss = false;
  const outside = new Set<string>();

  const style = (css: string) => {
    const clean = cleanCss(css);
    remoteCss ||= clean.changed;
    return clean.css;
  };
  const html = sanitizeHtml(raw, {
    allowedTags: TAGS,
    allowVulnerableTags: true, // <style>: its text is cleaned below
    allowedAttributes: {
      "*": ANYWHERE,
      a: ["href", "name", "target"],
      img: ["src", "alt", "border"],
      table: ["border", "cellpadding", "cellspacing"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      col: ["span"],
      colgroup: ["span"],
      font: ["color", "face", "size"],
      ol: ["start", "type"],
      meta: ["charset", "name", "content"],
      style: ["media"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowProtocolRelative: false,
    parseStyleAttributes: false,
    nonTextTags: ["script", "noscript", "textarea", "option", "select", "iframe", "object", "video", "audio", "svg"],
    onOpenTag: (name) => {
      if (REMOVED.includes(name)) removed++;
    },
    transformTags: {
      "*": (tagName, attribs) => ({ tagName, attribs: { ...attribs, ...(attribs.style && { style: style(attribs.style) }) } }),
    },
    exclusiveFilter: (frame) => {
      if (frame.tag !== "img") return false;
      if (isTracker(frame.attribs)) {
        trackers++;
        return true;
      }
      const src = frame.attribs.src ?? "";
      if (OWN_PICTURE.test(src)) return false;
      if (isOutside(src)) outside.add(src);
      return true;
    },
  }).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, open: string, css: string, close: string) => open + style(css) + close);

  const usable = marker("essay").test(html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]*>/g, ""));
  say(usable ? "ok" : "bad", usable ? "The essay has a place." : "Put {{essay}} where the essay should go. Without it, this can’t be used.");
  const leaves = LEAVE_LINK.test(html);
  say(leaves ? "ok" : "fixed", leaves ? "It has an unsubscribe link." : "It has no unsubscribe link, so Publik adds one at the bottom.");
  if (usable && !takesPicks(html)) say("fixed", "Links you pick come right after the essay. Put {{picks}} below your sign-off to have them there.");
  if (removed) say("fixed", "Scripts, forms and embeds are taken out. Email apps block them.");
  if (trackers) say("fixed", trackers === 1 ? "A tracking picture is taken out." : `${trackers} tracking pictures are taken out.`);
  if (remoteCss) say("fixed", "Fonts and background pictures from the CSS are left out, since they load from elsewhere.");
  if (outside.size) say("fixed", outside.size === 1 ? "A picture from another site is copied to your Publik when you save." : `${outside.size} pictures from other sites are copied to your Publik when you save.`);
  const unknown = [...new Set([...html.matchAll(EVERY_MARKER)].map((m) => m[1].trim()))].filter((m) => !(MARKERS as readonly string[]).includes(m));
  if (unknown.length) say("fixed", `Publik doesn’t know ${unknown.map((u) => `{{${u}}}`).join(", ")}, so nothing shows there.`);
  return { html, findings, usable };
}

/** Whether her template says where an essay's picks go. */
export const takesPicks = (html: string): boolean => marker("picks").test(html);

/** Copy pictures from other sites here and point to the copies. Those that can't be fetched keep their address, and are left out of emails. */
export async function bringPictures(raw: string): Promise<{ html: string; missing: number }> {
  let html = raw;
  let missing = 0;
  const all = outsidePictures(raw);
  for (const src of all.slice(0, MAX_PICTURES)) {
    const got = await fetchPicture(src.startsWith("//") ? `https:${src}` : src.replace(/^http:/i, "https:"), "anywhere");
    if ("id" in got) {
      // as written in the file, where & may be spelled out
      for (const written of new Set([src, src.replace(/&/g, "&amp;")])) html = html.replaceAll(written, `/api/media/${got.id}`);
    } else missing++;
  }
  return { html, missing: missing + Math.max(0, all.length - MAX_PICTURES) };
}

/** Her page with the words in place. `values` are HTML already. */
export function fillOwnHtml(clean: string, values: Record<Marker, string>, origin: string, leaveNote: string, credit: string): string {
  let html = clean.replace(/(<img[^>]*\ssrc=")(\/api\/media\/[A-Za-z0-9_-]+)"/gi, `$1${origin}$2/email"`);
  const last = (LEAVE_LINK.test(html) ? "" : leaveNote) + credit;
  const end = html.search(/<\/body>/i);
  html = end < 0 ? html + last : html.slice(0, end) + last + html.slice(end);
  html = html.replace(EVERY_MARKER, (_, name: string) => values[name.trim() as Marker] ?? "");
  if (/<html[\s>]/i.test(html)) return `<!DOCTYPE html>\n${html}`;
  return `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n</head>\n${/<body[\s>]/i.test(html) ? html : `<body>\n${html}\n</body>`}\n</html>`;
}

export const tooLongForGmail = (html: string) => Buffer.byteLength(html) > GMAIL_BYTES;
