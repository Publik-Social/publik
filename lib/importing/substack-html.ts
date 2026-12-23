/**
 * What Substack puts in an essay's HTML besides the words: subscribe boxes,
 * share buttons, footnotes, players and cards. Substack doesn't describe it
 * anywhere; the class names are the ones other importers look for (Ghost's
 * mg-substack among them). The rest is in essay-html.
 */
import type { Element } from "domhandler";
import { classOf, convertEssay, esc, find, has, str, textOf, web, type Converted, type ConvertHooks, type Kit, type Service } from "@/lib/importing/essay-html";

/** subscribe boxes, share and comment buttons, the "read on" line */
const FURNITURE = /(^|\s)(subscription-widget|subscribe-widget|paywall-jump|captioned-button-wrap|directMessage|install-substack-app-embed|community-chat)/;
const BUTTON_FURNITURE = /%%|\/subscribe\b|[?&]action=share|\/share\b|\/comments\b|\/leaderboard\b/;
const LOST = /(^|\s)(native-video-embed|native-audio-embed|poll-embed|file-embed-wrapper)/;

/** What Substack writes beside its boxes: data-attrs='{"videoId":"…"}' */
function dataOf(el: Element): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(el.attribs["data-attrs"] ?? "");
    return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
/** A box Substack makes from its own data; null = an ordinary element. */
function box(el: Element, { linkLine, figure, figureOf, each, blocks, leaveOut }: Kit): string | null {
  const cls = classOf(el);
  if (FURNITURE.test(cls)) return "";
  if (LOST.test(cls)) return leaveOut();
  if (has(el, "footnote-anchor")) return `[${esc(textOf(el.children).trim())}]`;
  if (el.name === "a" && !find(el, (e) => e.name === "img") && /%%/.test(el.attribs.href ?? "")) return "";
  const data = dataOf(el);
  if (has(el, "button-wrapper")) {
    const a = find(el, (e) => e.name === "a");
    const href = web(data.url) || web(a?.attribs.href);
    return !href || BUTTON_FURNITURE.test(href) ? "" : linkLine(href, str(data.text) || textOf(el.children).trim());
  }
  if (has(el, "image-gallery-embed")) {
    const gallery = (data.gallery ?? {}) as { images?: { src?: unknown; alt?: unknown }[]; caption?: unknown; alt?: unknown };
    const images = Array.isArray(gallery.images) ? gallery.images : [];
    // the caption belongs to all of them; it goes under the last
    return images.map((im, i) => figure(str(im?.src), str(im?.alt) || str(gallery.alt), i === images.length - 1 ? str(gallery.caption) : "")).join("");
  }
  if (has(el, "youtube-wrap") && str(data.videoId)) return linkLine(`https://www.youtube.com/watch?v=${encodeURIComponent(str(data.videoId))}`, "Watch on YouTube");
  if (has(el, "vimeo-wrap") && str(data.videoId)) return linkLine(`https://vimeo.com/${encodeURIComponent(str(data.videoId))}`, "Watch on Vimeo");
  if (has(el, "tweet") || has(el, "twitter-embed")) {
    const text = str(data.full_text) || textOf(find(el, (e) => /(^|\s)tweet-text/.test(classOf(e)))?.children ?? []).trim();
    const name = str(data.name) || textOf(find(el, (e) => /(^|\s)tweet-author-name/.test(classOf(e)))?.children ?? []).trim();
    const url = web(data.url) || web(find(el, (e) => e.name === "a")?.attribs.href);
    const quote = text ? `<blockquote>${text.split(/\n+/).map((l) => `<p>${esc(l)}</p>`).join("")}</blockquote>` : "";
    return quote + (url ? linkLine(url, name ? `${name} on X` : "See the post on X") : "");
  }
  if (has(el, "footnote")) {
    const number = textOf(find(el, (e) => has(e, "footnote-number"))?.children ?? []).trim();
    const content = find(el, (e) => has(e, "footnote-content"));
    const body = content ? each(content.children) : "";
    return body.startsWith("<p>") ? `<p>[${esc(number)}] ${body.slice(3)}` : `<p>[${esc(number)}] ${body}</p>`;
  }
  if (has(el, "pullquote")) return `<blockquote data-pull="true">${blocks(el.children)}</blockquote>`;
  if (has(el, "latex-rendered")) return str(data.persistentExpression) ? `<pre><code>${esc(str(data.persistentExpression))}</code></pre>` : "";
  if (has(el, "captioned-image-container") || has(el, "image3")) return find(el, (e) => e.name === "img") ? figureOf(el) : figure(str(data.src), str(data.alt), str(data.title));
  // a card for something elsewhere: another post, a song, an episode
  if (el.attribs["data-attrs"] && /(-wrap|-embed|-container|embed)(\s|$)/.test(cls)) {
    const url = web(data.url) || web(data.canonical_url) || web(data.post_url) || web(find(el, (e) => e.name === "a")?.attribs.href);
    if (url) return linkLine(url, str(data.title));
  }
  return null;
}

export const SUBSTACK: Service = { box, isNote: (el) => has(el, "footnote") };

/** The essay, and the picture that stood before its first word, without a caption: its cover. */
export function convertSubstackHtml(html: string, hooks: ConvertHooks): Converted & { cover: { address: string; figure: string } | null } {
  const made = convertEssay(html, hooks, SUBSTACK);
  const first = /^<figure><img src="([^"]+)" alt="[^"]*"><\/figure>/.exec(made.html);
  return first ? { ...made, html: made.html.slice(first[0].length).trim(), cover: { address: first[1], figure: first[0] } } : { ...made, cover: null };
}
