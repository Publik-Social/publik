/**
 * What Ghost puts in a post's HTML besides the words: its cards, all with a
 * class that starts with kg-. Names as in @tryghost/kg-default-nodes. The
 * rest is in essay-html.
 */
import { isTag, type Element } from "domhandler";
import { classOf, esc, find, has, inside, textOf, web, type Kit, type Service } from "@/lib/importing/essay-html";

/** sign-up forms, and what was only ever in the email */
const FURNITURE = /(^|\s)kg-(signup-card|email-card|email-cta|cta-sponsor-label-wrapper|audio-hide)(\s|$)/;
const LOST = /(^|\s)kg-(video-card|audio-card|file-card)(\s|$)/;
const PORTAL = /#\/(portal|share|search)\b/;

const words = (el: Element | undefined) => (el ? textOf(el.children).replace(/\s+/g, " ").trim() : "");

/** A player from elsewhere as a link to what it plays. */
export function player(src: string): [href: string, title: string] {
  const url = new URL(src);
  const site = url.hostname.replace(/^(www|player|open|w|embed)\./, "");
  const id = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
  if (/^youtube(-nocookie)?\.com$/.test(site) && url.pathname.startsWith("/embed/") && id !== "videoseries") return [`https://www.youtube.com/watch?v=${id}`, "Watch on YouTube"];
  if (site === "vimeo.com") return [`https://vimeo.com/${id}`, "Watch on Vimeo"];
  if (site === "spotify.com") return [src.replace("/embed/", "/"), "Listen on Spotify"];
  return [src, `Open on ${site}`];
}

function box(el: Element, { linkLine, figure, each, blocks, leaveOut }: Kit): string | null {
  const cls = classOf(el);
  if (FURNITURE.test(cls)) return "";
  if (LOST.test(cls)) return leaveOut();
  if (el.name === "iframe") {
    const src = web(el.attribs.src?.replace(/^\/\//, "https://"));
    return src && URL.canParse(src) ? linkLine(...player(src)) : "";
  }
  const caption = () => {
    const text = words(find(el, (e) => e.name === "figcaption"));
    return text ? `<p><em>${esc(text)}</em></p>` : "";
  };
  if (has(el, "kg-bookmark-card")) {
    const href = web(find(el, (e) => has(e, "kg-bookmark-container"))?.attribs.href);
    return (href ? linkLine(href, words(find(el, (e) => has(e, "kg-bookmark-title")))) : "") + caption();
  }
  if (has(el, "kg-gallery-card")) {
    const images = [...inside(el.children)].filter((e) => e.name === "img");
    const under = words(find(el, (e) => e.name === "figcaption"));
    // the caption belongs to all of them; it goes under the last
    return images.map((im, i) => figure(im.attribs.src ?? "", im.attribs.alt ?? "", i === images.length - 1 ? under : "")).join("");
  }
  // a player or a piece of code with words under it
  if (el.name === "figure" && !find(el, (e) => e.name === "img")) {
    return each(el.children.filter((c) => !(isTag(c) && c.name === "figcaption"))) + caption();
  }
  if (has(el, "kg-callout-card")) return `<blockquote>${blocks(el.children)}</blockquote>`;
  if (has(el, "kg-callout-emoji")) return `${esc(words(el))} `;
  if (el.name === "a") {
    if (PORTAL.test(el.attribs.href ?? "") && has(el, "kg-btn")) return "";
    // a button is a line of its own
    if (/(^|\s)(kg-btn|kg-cta-button|kg-product-card-button|kg-header-card-button)(\s|$)/.test(cls)) return web(el.attribs.href) ? linkLine(web(el.attribs.href), words(el)) : "";
    if (/^#fnref/.test(el.attribs.href ?? "")) return ""; // the arrow back up from a footnote
    if (/^#fn/.test(el.attribs.href ?? "")) return `[${esc(words(el).replace(/^\[|\]$/g, ""))}]`;
  }
  if (el.name === "tr") {
    // there are no tables in essays here: a row becomes a line
    const cells = el.children.flatMap((c) => (isTag(c) && (c.name === "td" || c.name === "th") ? [each(c.children).trim()] : []));
    return cells.some(Boolean) ? `<p>${cells.join(" | ")}</p>` : "";
  }
  return null;
}

export const GHOST: Service = { box };

const BLOCK = /<!--\s*kg-gated-block:begin ([^\n]+?)\s*-->([\s\S]*?)<!--\s*kg-gated-block:end\s*-->/g;

/**
 * A post can have parts that only some readers saw. Those who can read it
 * here get what everyone among them could read there, never more.
 */
export function forReaders(html: string, who: "everyone" | "members" | "paying"): { html: string; hidden: number } {
  let hidden = 0;
  const out = html.replace(BLOCK, (_, rules: string, inner: string) => {
    const segment = /memberSegment:"([^"]*)"/.exec(rules)?.[1] ?? "";
    const groups = segment.split(",");
    const seen = who === "everyone" ? /nonMember:"?true/.test(rules) : groups.includes(who === "members" ? "status:free" : "status:-free");
    if (seen) return inner;
    // only for people who hadn't signed up: an invitation to do so, not a loss
    if (segment) hidden++;
    return "";
  });
  return { html: out, hidden };
}
