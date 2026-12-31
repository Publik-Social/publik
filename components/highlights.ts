"use client";

import { squeeze } from "@/lib/comment-view";

/**
 * Finding words in an essay on the page, and the other way round. Text is
 * compared without its spaces, and footnotes' numbers don't count, so what a
 * reader marks matches the stored essay however the browser breaks it.
 */
/** `gap`: a space, or a new paragraph, comes right before it */
type Spot = { node: Text; at: number; gap: boolean };
const LEFT_OUT = ".fn-ref, .footnotes, [data-video], [data-event], script, style, [data-comments]";

/** Every character that isn't a space, and where it is. */
export function readText(root: HTMLElement): { text: string; spots: Spot[] } {
  const spots: Spot[] = [];
  let text = "";
  let gap = false;
  let block: Element | null = null;
  for (const body of root.querySelectorAll<HTMLElement>(".article-body")) {
    const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest(LEFT_OUT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null) {
      for (let at = 0; at < node.data.length; at++) {
        if (squeeze(node.data[at]) === "") {
          gap = true;
          continue;
        }
        const here = blockOf(node);
        text += node.data[at];
        spots.push({ node, at, gap: gap || here !== block });
        gap = false;
        block = here;
      }
    }
  }
  return { text, spots };
}

/** Where these words stand. With the words before them, when they come more than once. */
export function findWords({ text, spots }: ReturnType<typeof readText>, quote: string, prefix: string): Range | null {
  const wanted = squeeze(quote);
  if (!wanted) return null;
  const before = squeeze(prefix);
  const both = before ? text.indexOf(before + wanted) : -1;
  const start = both >= 0 ? both + before.length : text.indexOf(wanted);
  if (start < 0) return null;
  const range = document.createRange();
  const first = spots[start];
  const last = spots[start + wanted.length - 1];
  range.setStart(first.node, first.at);
  range.setEnd(last.node, last.at + 1);
  return range;
}

/** What is marked right now, trimmed to whole characters, or null when it's nothing or outside the essay. */
export function markedIn(root: HTMLElement): { quote: string; prefix: string; rect: DOMRect } | null {
  const selection = getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const { spots } = readText(root);
  const inside = (s: Spot) => range.comparePoint(s.node, s.at) === 0 && range.comparePoint(s.node, s.at + 1) === 0;
  const from = spots.findIndex(inside);
  if (from < 0) return null;
  let to = from;
  while (to + 1 < spots.length && inside(spots[to + 1])) to++;
  const said = (a: number, b: number) =>
    spots
      .slice(a, b + 1)
      .map((s, i) => (i > 0 && s.gap ? " " : "") + s.node.data[s.at])
      .join("");
  return { quote: said(from, to), prefix: from > 0 ? said(Math.max(0, from - 24), from - 1) : "", rect: range.getBoundingClientRect() };
}

/** The paragraph, heading or list item a piece of text is in. */
export const blockOf = (node: Node): Element | null => (node.parentElement?.closest("p, li, h2, h3, h4, blockquote, figcaption, pre") as Element | null) ?? null;

/* ---- the switch by the byline ---- */

let on = false;
const listeners = new Set<() => void>();
export const showHighlights = (next: boolean): void => {
  on = next;
  listeners.forEach((l) => l());
};
export const highlightsOn = (): boolean => on;
export const highlightsOff = (): boolean => false;
export const onHighlights = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
