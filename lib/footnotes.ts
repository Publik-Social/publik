/**
 * Footnotes in an essay. In what is stored a footnote is two links that name
 * each other: the number in the text (#fn-key) and, after the note in a list
 * at the end, the way back (#fnref-key). The editor writes them so
 * (components/footnotes). WordPress, Substack, Word, Google Docs and Markdown
 * do much the same, so footnotes pasted from there are recognised too, though
 * their links often still lead to where the essay was first published.
 *
 * Here a number and a note that point at each other become a real footnote:
 * a small raised number, the notes set apart under the text, and both links
 * staying on the page. What is stored doesn't change; anything that isn't
 * such a pair is left alone. Input must already be sanitized.
 */
import { parseDocument } from "htmlparser2";
import { hasChildren, isTag, isText, type ChildNode, type Element } from "domhandler";

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
/** How each program names the way back up; tried before NOTE, which some of these would match too. */
const BACK = [
  new RegExp(`^(?:fn-)?(${UUID})-link$`, "i"), // WordPress
  /^footnote-anchor-(.+)$/, // Substack
  /^_?((?:ftn|edn))ref(\d+)$/, // Word
  /^ftnt_ref(\d+)$/, // Google Docs
  /^(?:user-content-)?fnref[:-]?(.+)$/, // Markdown
];
const NOTE = [
  new RegExp(`^(?:fn-)?(${UUID})$`, "i"),
  /^footnote-(\d.*)$/,
  /^_?((?:ftn|edn))(\d+)$/,
  /^ftnt(\d+)$/,
  /^(?:user-content-)?fn[:-]?(.+)$/,
];

const textOf = (nodes: ChildNode[]): string => nodes.map((n) => (isText(n) ? n.data : hasChildren(n) ? textOf(n.children) : "")).join("");

type Mark = { el: Element; key: string; back: boolean };

function markOf(el: Element): Mark | null {
  const href = el.attribs.href ?? "";
  const at = href.indexOf("#");
  if (at < 0) return null;
  const name = href.slice(at + 1);
  for (const [back, patterns] of [[true, BACK], [false, NOTE]] as const) {
    for (const [i, pattern] of patterns.entries()) {
      const m = pattern.exec(name);
      // the page is part of the key: two essays' notes are never one pair
      if (m) return { el, key: [href.slice(0, at), i, ...m.slice(1)].join(" "), back };
    }
  }
  return null;
}

function marksIn(nodes: ChildNode[], out: Mark[] = []): Mark[] {
  for (const node of nodes) {
    if (!hasChildren(node)) continue;
    const mark = isTag(node) && node.name === "a" ? markOf(node) : null;
    if (mark) out.push(mark);
    else marksIn(node.children, out);
  }
  return out;
}

/** "Footnotes" above the notes: a heading, or a short line all in bold. */
function isTitle(node: ChildNode | undefined): boolean {
  if (!node || !isTag(node)) return false;
  if (/^h[2-4]$/.test(node.name)) return true;
  const inside = node.children.filter((c) => !isText(c) || c.data.trim());
  return node.name === "p" && inside.length === 1 && isTag(inside[0]) && inside[0].name === "strong" && textOf(node.children).length <= 40;
}

const NOTES_OPEN = '<section class="footnotes" aria-label="Footnotes">';

export type FootnoteOptions = {
  /** the essay's own address, for places where a link within the page doesn't work (email): numbers lead there, and there are no ways back */
  page?: string;
};

type Edit = { from: number; to: number; text: string };

/** The html with each edit made; an insertion at a place comes before what replaces it. */
function edited(html: string, edits: Edit[]): string {
  edits.sort((a, b) => a.from - b.from || a.to - b.to);
  let out = "";
  let at = 0;
  for (const e of edits) {
    // inside something already replaced
    if (e.from < at) continue;
    out += html.slice(at, e.from) + e.text;
    at = e.to;
  }
  return out + html.slice(at);
}

/** The pairs: a number in the text, and after it a note with a way back. Null when there are none. */
function pairsIn(html: string) {
  if (!html.includes("#")) return null;
  const top = parseDocument(html, { withStartIndices: true, withEndIndices: true }).children as ChildNode[];
  const marks = marksIn(top);
  const numbers = new Map<string, number>();
  const backs: Mark[] = [];
  for (const [i, m] of marks.entries()) {
    if (!m.back || numbers.has(m.key) || !marks.slice(0, i).some((r) => !r.back && r.key === m.key)) continue;
    numbers.set(m.key, numbers.size + 1);
    backs.push(m);
  }
  if (backs.length === 0) return null;
  return { top, numbers, backs, refs: marks.filter((m) => !m.back && numbers.has(m.key)) };
}

/** What to put for a number, and the edit that brings it against its word. */
function atWord(html: string, el: Element): { space: Edit[]; stop: string } {
  const before = el.prev && isText(el.prev) ? el.prev : null;
  const length = before ? /\s+$/.exec(html.slice(before.startIndex!, before.endIndex! + 1))?.[0].length ?? 0 : 0;
  return {
    space: length ? [{ from: el.startIndex! - length, to: el.startIndex!, text: "" }] : [],
    // a full stop caught in the link belongs to the sentence
    stop: /\d([.,])\s*$/.exec(textOf(el.children))?.[1] ?? "",
  };
}

export function withFootnotes(html: string, { page }: FootnoteOptions = {}): string {
  const pairs = pairsIn(html);
  if (!pairs) return html;
  const { top, numbers, backs, refs } = pairs;
  const edits: Edit[] = [];
  const replace = (node: ChildNode, text: string) => edits.push({ from: node.startIndex!, to: node.endIndex! + 1, text });
  const insert = (at: number, text: string) => edits.push({ from: at, to: at, text });

  const met = new Set<string>();
  for (const { el, key } of refs) {
    const n = numbers.get(key)!;
    const { space, stop } = atWord(html, el);
    edits.push(...space);
    const id = page || met.has(key) ? "" : ` id="fnref-${n}"`;
    met.add(key);
    replace(el, `${stop}<sup class="fn-ref"><a href="${page ?? ""}#fn-${n}"${id} aria-label="Footnote ${n}">${n}</a></sup>`);
  }

  for (const { el, key } of backs) {
    const n = numbers.get(key)!;
    let block: Element = el;
    while (block.parent && isTag(block.parent) && block.name !== "li") block = block.parent;
    // the note is a list item, which numbers itself, or a paragraph that starts with its number
    const numbered = block.name === "li";
    if (!page && block !== el) insert(html.indexOf(">", block.startIndex!), ` id="fn-${n}"`);
    const way = page ? (numbered ? "" : `${n}.`) : `<a class="fn-back" href="#fnref-${n}" aria-label="Back to the text">${numbered ? "\u21a9\ufe0e" : `${n}.`}</a>`;
    // beside the note's paragraph (the editor's own): it goes at the end of its last line
    if (numbered && el.prev && isTag(el.prev) && el.prev.name === "p") {
      if (way) insert(el.prev.endIndex! + 1 - "</p>".length, ` ${way}`);
      replace(el, "");
    } else replace(el, way);
  }

  // the notes stand apart under the text, when they are together there
  const holds = (node: ChildNode, all: Mark[]) => all.some((m) => m.el.startIndex! >= node.startIndex! && m.el.endIndex! <= node.endIndex!);
  let first = top.findIndex((node) => holds(node, backs));
  let last = top.findLastIndex((node) => holds(node, backs));
  // Substack: the number is a line of its own, and the note is the line after
  if (textOf([top[last]]).trim().length <= 4 && top[last + 1]) last += 1;
  while (first > 0 && isText(top[first - 1])) first -= 1;
  if (isTitle(top[first - 1])) first -= 1;
  const region = top.slice(first, last + 1);
  const whole = region.every((node) => (isText(node) || isTag(node)) && !(isTag(node) && (node.name === "div" || node.name === "hr")));
  if (whole && !region.some((node) => holds(node, refs))) {
    insert(top[first].startIndex!, NOTES_OPEN);
    insert(top[last].endIndex! + 1, "</section>");
    // the text ends where the notes begin: its last paragraph gets the end mark
    const end = top.slice(0, first).findLast((node) => !isText(node));
    if (!page && end && isTag(end) && end.name === "p" && !end.attribs.class) insert(end.startIndex! + 2, ' class="end"');
  }

  return edited(html, edits);
}

/** Eight hex digits. (randomUUID is missing on a plain http address; this isn't.) */
export const newFootnoteKey = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** The tags that may stand inside a note in the editor; the rest is taken off and its words kept. */
const INLINE = /^<\/?(?:a|strong|b|em|i|s|u|code|br|span)\b/i;

const noteWords = (html: string) =>
  html
    .replace(/<\/(?:p|div|li|h[1-6])>\s*(?=<(?:p|div|li|ul|ol|h[1-6])\b)/gi, "<br>")
    .replace(/<[^>]*>/g, (tag) => (INLINE.test(tag) ? tag : ""))
    .replace(/^(?:\s|&nbsp;|<br\s*\/?>)+|(?:\s|&nbsp;|<br\s*\/?>)+$/gi, "");

/**
 * Footnotes as the editor keeps them, whichever program they came from:
 * every number under a key of its own, and the notes in one list where the
 * first of them stood. For what is loaded into the editor and what is pasted
 * there, so it takes any HTML; the editor's own passes through unchanged.
 */
export function footnotesForEditor(html: string): string {
  const pairs = pairsIn(html);
  if (!pairs) return html;
  const edits: Edit[] = [];
  const keys = new Map<string, string>();
  for (const key of pairs.numbers.keys()) {
    // two documents both have a note called 1, so only the editor's own keys are kept
    const own = /^ \d+ ([0-9a-f]{8})$/.exec(key);
    keys.set(key, own ? own[1] : newFootnoteKey());
  }

  const notes: string[] = [];
  const taken = new Set<ChildNode>();
  for (const { el, key } of pairs.backs) {
    let block: ChildNode = el;
    while (block.parent && isTag(block.parent) && !/^(?:li|p|div)$/.test(block.name)) block = block.parent;
    if (block === el || !isTag(block)) return html;
    if (block.name === "p" && block.parent && isTag(block.parent) && block.parent.name === "li") block = block.parent;
    const inside = (b: Element) => (b.firstChild ? html.slice(b.firstChild.startIndex!, b.lastChild!.endIndex! + 1) : "");
    let words = noteWords(inside(block).replace(html.slice(el.startIndex!, el.endIndex! + 1), ""));
    let gone: Element = block;
    if (block.name === "li") {
      const list: ChildNode | null = block.parent && isTag(block.parent) ? block.parent : null;
      // a list that is more than notes stays as it is, and so do its links
      const items = list?.children.filter((c): c is Element => isTag(c)) ?? [];
      if (!list || !items.every((item) => pairs.backs.some((b) => b.el.startIndex! > item.startIndex! && b.el.endIndex! < item.endIndex!))) return html;
      gone = list;
    } else if (!words) {
      // Substack: the number is a line of its own, and the note is the line after
      let next = block.next;
      while (next && !isTag(next)) next = next.next;
      if (next && isTag(next) && next.name === "p" && !pairs.backs.some((b) => b.el.startIndex! > next.startIndex! && b.el.endIndex! < next.endIndex!)) {
        words = noteWords(inside(next));
        taken.add(next);
      }
    }
    taken.add(gone);
    notes.push(`<li><p>${words}</p><a href="#fnref-${keys.get(key)}">\u21a9\ufe0e</a></li>`);
  }

  for (const { el, key } of pairs.refs) {
    // a number inside a note that is moved
    if ([...taken].some((t) => el.startIndex! > t.startIndex! && el.endIndex! < t.endIndex!)) return html;
    const { space, stop } = atWord(html, el);
    edits.push(...space, { from: el.startIndex!, to: el.endIndex! + 1, text: `${stop}<a href="#fn-${keys.get(key)}">${pairs.numbers.get(key)}</a>` });
  }
  const places = [...taken].sort((a, b) => a.startIndex! - b.startIndex!);
  for (const [i, node] of places.entries()) edits.push({ from: node.startIndex!, to: node.endIndex! + 1, text: i === 0 ? `<ol>${notes.join("")}</ol>` : "" });
  return edited(html, edits);
}

const RAISED = "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079";
/** Numbers as raised characters, for apps that don't know <sup> or take it off (Mastodon). */
export const withRaisedNumbers = (html: string) =>
  html
    .replace(/<sup class="fn-ref">([\s\S]*?)<\/sup>/g, (_, inside: string) =>
      inside.replace(/ aria-label="[^"]*"/, "").replace(/\d+(?=<\/a>$|$)/, (n) => [...n].map((d) => RAISED[Number(d)]).join("")),
    )
    .replace(/<\/?section[^>]*>/g, "");

const CUT = "<hr data-cut>";
/** An opening on its own: its notes may be in the rest, which only numbers them here. */
export function openingFootnotes(opening: string, rest: string, options?: FootnoteOptions): string {
  return withoutFootnoteLinks(withFootnotes(`${opening}${CUT}${rest}`, options).split(CUT)[0]);
}

/** Without the numbers and arrows the editor wrote: for plain text, where they'd stick to the words. */
export const withoutFootnoteMarks = (html: string) => html.replace(/<a\b[^>]*\shref="#fn(?:ref)?-[0-9a-f]{8}"[^>]*>[^<]*<\/a>/g, "");

/** An opening without its notes (an essay for supporters): the numbers stay, and lead nowhere. */
export const withoutFootnoteLinks = (html: string) => html.replace(/(<sup class="fn-ref">)<a [^>]*>(\d+)<\/a>/g, "$1$2");

/** The text, its notes, and what follows them, for an email that styles the notes on their own. */
export function splitNotes(html: string): [string, string, string] {
  const from = html.indexOf(NOTES_OPEN);
  if (from < 0) return [html, "", ""];
  const to = html.indexOf("</section>", from);
  return [html.slice(0, from), html.slice(from + NOTES_OPEN.length, to), html.slice(to + "</section>".length)];
}
