/**
 * An essay's sanitized HTML as a flat list of blocks, for the native app:
 * it sets the text itself and has no HTML engine. Input must already have
 * been through sanitizeArticleHtml, which is what content_html holds, so
 * the tags are the editor's own and well formed.
 */
import { decodeEntities } from "@/lib/text";

export type TextRun = { text: string; bold?: true; italic?: true; code?: true; strike?: true; href?: string };
export type ArticleBlock =
  | { type: "p" | "h2" | "h3" | "quote" | "pull" | "li" | "code" | "caption"; runs: TextRun[]; number?: number }
  | { type: "image"; url: string; alt: string | null }
  | { type: "rule" };

type TextType = Exclude<ArticleBlock, { type: "image" | "rule" }>["type"];

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? decodeEntities(m[1]) : null;
};

export function articleBlocks(html: string): ArticleBlock[] {
  const out: ArticleBlock[] = [];
  let runs: TextRun[] = [];
  let type: TextType = "p";
  let number: number | undefined;
  let quote: "quote" | "pull" | null = null;
  /** open lists; an ordered one holds its next number */
  const lists: (number | null)[] = [];
  const on = { bold: 0, italic: 0, code: 0, strike: 0 };
  let href: string | null = null;

  const flush = () => {
    if (runs.some((r) => r.text.trim())) {
      // line breaks at the edges of a block are markup, not text
      runs[0].text = runs[0].text.replace(/^\s+/, "");
      runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, "");
      out.push({ type, runs: runs.filter((r) => r.text), ...(number != null ? { number } : {}) });
    }
    runs = [];
    number = undefined;
  };
  const push = (text: string) => {
    if (!text) return;
    runs.push({
      text,
      ...(on.bold > 0 ? { bold: true as const } : {}),
      ...(on.italic > 0 ? { italic: true as const } : {}),
      ...(on.code > 0 ? { code: true as const } : {}),
      ...(on.strike > 0 ? { strike: true as const } : {}),
      ...(href ? { href } : {}),
    });
  };

  for (const token of html.match(/<[^>]+>|[^<]+/g) ?? []) {
    if (token[0] !== "<") {
      const text = decodeEntities(token);
      push(type === "code" ? text : text.replace(/\s+/g, " "));
      continue;
    }
    const m = /^<(\/?)([a-z0-9]+)/i.exec(token);
    if (!m) continue;
    const open = m[1] === "";
    const step = open ? 1 : -1;
    switch (m[2].toLowerCase()) {
      case "strong":
        on.bold += step;
        break;
      case "em":
        on.italic += step;
        break;
      case "s":
        on.strike += step;
        break;
      case "code":
        // inside <pre> the whole block is code already
        if (type !== "code") on.code += step;
        break;
      case "a":
        href = open ? attr(token, "href") : null;
        break;
      case "br":
        push("\n");
        break;
      case "p":
        // the first paragraph of a list item is the item
        if (open && type === "li" && runs.length === 0) break;
        flush();
        type = quote ?? "p";
        break;
      case "h2":
      case "h3":
      case "h4":
        flush();
        type = open ? (m[2].toLowerCase() === "h2" ? "h2" : "h3") : "p";
        break;
      case "pre":
        flush();
        type = open ? "code" : "p";
        break;
      case "blockquote":
        flush();
        quote = open ? (attr(token, "data-pull") ? "pull" : "quote") : null;
        type = quote ?? "p";
        break;
      case "ul":
      case "ol":
        flush();
        if (open) lists.push(m[2].toLowerCase() === "ol" ? Number(attr(token, "start") ?? 1) || 1 : null);
        else lists.pop();
        type = quote ?? "p";
        break;
      case "li": {
        flush();
        type = open ? "li" : (quote ?? "p");
        const next = lists[lists.length - 1];
        if (open && next != null) {
          number = next;
          lists[lists.length - 1] = next + 1;
        }
        break;
      }
      case "figcaption":
        flush();
        type = open ? "caption" : "p";
        break;
      case "img": {
        flush();
        const url = attr(token, "src");
        if (url) out.push({ type: "image", url, alt: attr(token, "alt") });
        break;
      }
      case "hr":
        flush();
        out.push({ type: "rule" });
        break;
    }
  }
  flush();
  return out;
}
