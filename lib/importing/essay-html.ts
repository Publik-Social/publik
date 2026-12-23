/**
 * Another service's essay HTML as an essay in Publik: the same words,
 * headings, lists, quotes and pictures. What a service adds of its own
 * (boxes, buttons, players) is told apart in its own file: substack-html
 * and ghost-html. Anything unknown keeps its text. The result still goes
 * through sanitizeArticleHtml.
 */
import { isTag, isText, type ChildNode, type Element } from "domhandler";
import { parseDocument } from "htmlparser2";

export type ConvertHooks = {
  /** a picture's own copy ("/api/media/…"), or null when it couldn't be fetched */
  picture: (src: string) => string | null;
  /** another address for a link, null to keep it, or "" to keep only its words */
  link: (href: string) => string | null;
};

export type Converted = {
  html: string;
  /** players, polls and files that have no place in an essay here */
  lost: number;
};

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const KEEP = new Set(["p", "h2", "h3", "h4", "strong", "em", "s", "u", "code", "pre", "blockquote", "ul", "ol", "li"]);
const AS: Record<string, string> = { h1: "h2", h5: "h4", h6: "h4", b: "strong", i: "em", strike: "s", del: "s" };
const DROP = new Set(["script", "style", "button", "svg", "form", "input", "iframe", "noscript", "source", "template", "head", "title", "label"]);
export const classOf = (el: Element) => el.attribs.class ?? "";
export const has = (el: Element, name: string) => classOf(el).split(/\s+/).includes(name);

export function* inside(nodes: ChildNode[]): Generator<Element> {
  for (const n of nodes) {
    if (!isTag(n)) continue;
    yield n;
    yield* inside(n.children);
  }
}
export const find = (el: Element, test: (e: Element) => boolean): Element | undefined => {
  for (const e of inside(el.children)) if (test(e)) return e;
  return undefined;
};

export function textOf(nodes: ChildNode[]): string {
  let out = "";
  for (const n of nodes) {
    if (isText(n)) out += n.data;
    else if (isTag(n) && !DROP.has(n.name)) out += n.name === "br" ? "\n" : textOf(n.children);
  }
  return out;
}

export const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const web = (v: unknown) => (/^https?:\/\//.test(str(v)) ? str(v) : "");

/** What a service's own boxes are made with. */
export type Kit = {
  link: (href: string, inner: string) => string;
  linkLine: (href: string, title: string) => string;
  figure: (src: string, alt: string, caption: string) => string;
  figureOf: (el: Element) => string;
  each: (nodes: ChildNode[]) => string;
  blocks: (nodes: ChildNode[]) => string;
  /** something that has no place in an essay here */
  leaveOut: () => "";
};

export type Service = {
  /** a box the service makes; null = an ordinary element */
  box: (el: Element, kit: Kit) => string | null;
  /** belongs under the essay, after a line */
  isNote?: (el: Element) => boolean;
};

export function convertEssay(html: string, hooks: ConvertHooks, service: Service): Converted {
  let lost = 0;
  const link = (href: string, inner: string) => {
    const to = hooks.link(href) ?? href;
    return to ? `<a href="${esc(to)}">${inner}</a>` : inner;
  };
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
    if (!isTag(node)) return "";
    const made = service.box(node, kit);
    if (made != null) return made;
    if (DROP.has(node.name)) return "";
    if (node.name === "br") return "<br>";
    if (node.name === "hr") return "<hr>";
    if (node.name === "img" || node.name === "figure" || node.name === "picture") return figureOf(node);
    if (node.name === "a") {
      if (find(node, (e) => e.name === "img")) return figureOf(node);
      const href = node.attribs.href ?? "";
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
    // "one<em> </em>two": the space still keeps the words apart
    if (!inner.trim()) return /^(strong|em|s|u|code|sub|sup)$/.test(name) ? inner : "";
    const start = name === "ol" && /^\d+$/.test(node.attribs.start ?? "") ? ` start="${node.attribs.start}"` : "";
    return `<${name}${start}>${inner}</${name}>`;
  }

  const kit: Kit = { link, linkLine, figure, figureOf, each, blocks, leaveOut: () => (lost++, "") };
  const nodes = parseDocument(html).children as ChildNode[];
  const isNote = (n: ChildNode) => isTag(n) && service.isNote?.(n) === true;
  const notes = nodes.filter(isNote);
  let out = each(nodes.filter((n) => !isNote(n))).trim();
  if (notes.length) out += `<hr>${each(notes)}`;
  return { html: out, lost };
}

/** Every picture an essay shows, in order, so they can be fetched before it is written. */
export function picturesIn(html: string, service: Service): string[] {
  const found: string[] = [];
  convertEssay(html, { picture: (src) => (found.push(src), null), link: () => null }, service);
  return [...new Set(found)];
}

/** Every address an essay links to. */
export function linksIn(html: string, service: Service): string[] {
  const found: string[] = [];
  convertEssay(html, { picture: () => null, link: (href) => (found.push(href), null) }, service);
  return found;
}
