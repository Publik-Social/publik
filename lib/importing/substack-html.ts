/**
 * A Substack essay's HTML as an essay in Publik: the same words, headings,
 * lists, quotes, pictures and footnotes, without the subscribe boxes, share
 * buttons and trackers around them.
 *
 * Substack doesn't describe its HTML anywhere; the class names here are the
 * ones other importers look for (Ghost's mg-substack among them). Anything
 * unknown keeps its text. The result still goes through sanitizeArticleHtml.
 */
import { isTag, isText, type ChildNode, type Element } from "domhandler";
import { parseDocument } from "htmlparser2";

export type ConvertHooks = {
  /** a picture's own copy ("/api/media/…"), or null when it couldn't be fetched */
  picture: (src: string) => string | null;
  /** another address for a link, or null to keep it */
  link: (href: string) => string | null;
};

export type Converted = {
  html: string;
  /** /api/media address of a picture that stood before the first word, without a caption */
  cover: { address: string; figure: string } | null;
  /** players, polls and files that have no place in an essay here */
  lost: number;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const KEEP = new Set(["p", "h2", "h3", "h4", "strong", "em", "s", "u", "code", "pre", "blockquote", "ul", "ol", "li"]);
const AS: Record<string, string> = { h1: "h2", h5: "h4", h6: "h4", b: "strong", i: "em", strike: "s", del: "s" };
const DROP = new Set(["script", "style", "button", "svg", "form", "input", "iframe", "noscript", "source", "template", "head", "title", "label"]);
/** subscribe boxes, share and comment buttons, the "read on" line */
const FURNITURE = /(^|\s)(subscription-widget|subscribe-widget|paywall-jump|captioned-button-wrap|directMessage|install-substack-app-embed|community-chat)/;
const BUTTON_FURNITURE = /%%|\/subscribe\b|[?&]action=share|\/share\b|\/comments\b|\/leaderboard\b/;
const LOST = /(^|\s)(native-video-embed|native-audio-embed|poll-embed|file-embed-wrapper)/;

const classOf = (el: Element) => el.attribs.class ?? "";
const has = (el: Element, name: string) => classOf(el).split(/\s+/).includes(name);

function* inside(nodes: ChildNode[]): Generator<Element> {
  for (const n of nodes) {
    if (!isTag(n)) continue;
    yield n;
    yield* inside(n.children);
  }
}
const find = (el: Element, test: (e: Element) => boolean): Element | undefined => {
  for (const e of inside(el.children)) if (test(e)) return e;
  return undefined;
};

function textOf(nodes: ChildNode[]): string {
  let out = "";
  for (const n of nodes) {
    if (isText(n)) out += n.data;
    else if (isTag(n) && !DROP.has(n.name)) out += n.name === "br" ? "\n" : textOf(n.children);
  }
  return out;
}

/** What Substack writes beside its boxes: data-attrs='{"videoId":"…"}' */
function dataOf(el: Element): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(el.attribs["data-attrs"] ?? "");
    return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const web = (v: unknown) => (/^https?:\/\//.test(str(v)) ? str(v) : "");

/** Every picture an essay shows, in order, so they can be fetched before it is written. */
export function picturesIn(html: string): string[] {
  const found: string[] = [];
  convertSubstackHtml(html, { picture: (src) => (found.push(src), null), link: () => null });
  return [...new Set(found)];
}

/** Every address an essay links to. */
export function linksIn(html: string): string[] {
  const found: string[] = [];
  convertSubstackHtml(html, { picture: () => null, link: (href) => (found.push(href), null) });
  return found;
}

export function convertSubstackHtml(html: string, hooks: ConvertHooks): Converted {
  let lost = 0;
  const link = (href: string, inner: string) => `<a href="${esc(hooks.link(href) ?? href)}">${inner}</a>`;
  const linkLine = (href: string, title: string) => `<p>${link(href, esc(title || href))}</p>`;

  const figure = (src: string, alt: string, caption: string): string => {
    const own = web(src) ? hooks.picture(src) : null;
    if (!own) return caption ? `<p><em>${esc(caption)}</em></p>` : "";
    return `<figure><img src="${esc(own)}" alt="${esc(alt)}">${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}</figure>`;
  };
  const figureOf = (el: Element): string => {
    const img = el.name === "img" ? el : find(el, (e) => e.name === "img");
    if (!img) return each(el.children);
    const caption = find(el, (e) => e.name === "figcaption");
    return figure(img.attribs.src ?? "", img.attribs.alt ?? "", caption ? textOf(caption.children).replace(/\s+/g, " ").trim() : "");
  };

  /** A box Substack makes from its own data; null = an ordinary element. */
  function box(el: Element): string | null {
    const cls = classOf(el);
    if (FURNITURE.test(cls)) return "";
    if (LOST.test(cls)) {
      lost++;
      return "";
    }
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

  /** Children as blocks: loose text gets a paragraph. */
  function blocks(nodes: ChildNode[]): string {
    const inner = each(nodes);
    return /^\s*<(p|h[2-4]|ul|ol|blockquote|figure|pre|hr)\b/.test(inner) || !inner.trim() ? inner : `<p>${inner.trim()}</p>`;
  }

  function each(nodes: ChildNode[]): string {
    return nodes.map(one).join("");
  }

  function one(node: ChildNode): string {
    if (isText(node)) return esc(node.data);
    if (!isTag(node) || DROP.has(node.name)) return "";
    const made = box(node);
    if (made != null) return made;
    if (node.name === "br") return "<br>";
    if (node.name === "hr") return "<hr>";
    if (node.name === "img" || node.name === "figure" || node.name === "picture") return figureOf(node);
    if (node.name === "a") {
      if (has(node, "footnote-anchor")) return `[${esc(textOf(node.children).trim())}]`;
      if (find(node, (e) => e.name === "img")) return figureOf(node);
      const href = node.attribs.href ?? "";
      if (/%%/.test(href)) return "";
      return /^(https?:|mailto:)/.test(href) ? link(href, each(node.children)) : each(node.children);
    }
    const name = AS[node.name] ?? node.name;
    if (!KEEP.has(name)) return each(node.children);
    if (name === "pre") return `<pre><code>${esc(textOf(node.children))}</code></pre>`;
    if (name === "p" && find(node, (e) => e.name === "img")) {
      // a picture is a block of its own here: the words, then the pictures
      const pictures: string[] = [];
      const words = node.children.map((c) => {
        const out = one(c);
        if (!out.includes("<figure>")) return out;
        pictures.push(out);
        return "";
      }).join("");
      return (words.trim() ? `<p>${words}</p>` : "") + pictures.join("");
    }
    const inner = name === "blockquote" || name === "li" ? blocks(node.children) : each(node.children);
    if (!inner.trim()) return "";
    const start = name === "ol" && /^\d+$/.test(node.attribs.start ?? "") ? ` start="${node.attribs.start}"` : "";
    return `<${name}${start}>${inner}</${name}>`;
  }

  const nodes = parseDocument(html).children as ChildNode[];
  const footnotes = nodes.filter((n) => isTag(n) && has(n, "footnote"));
  const essay = nodes.filter((n) => !footnotes.includes(n));
  let out = each(essay).trim();
  if (footnotes.length) out += `<hr>${each(footnotes)}`;

  const first = /^<figure><img src="([^"]+)" alt="[^"]*"><\/figure>/.exec(out);
  if (first) out = out.slice(first[0].length).trim();
  return { html: out, cover: first ? { address: first[1], figure: first[0] } : null, lost };
}
