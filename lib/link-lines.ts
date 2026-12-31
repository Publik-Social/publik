/** Links that stand alone on a line of an essay, which can become more than a link: a player, an event. Safe for the browser. */
import { isTag, isText, type ChildNode } from "domhandler";
import { parseDocument } from "htmlparser2";

type LinkLine = { href: string; /** what the link says */ words: string; /** the link's own HTML */ link: string };

/** Sanitized essay HTML with each paragraph that is only a link handed to `turn`; what it returns takes the paragraph's place, null leaves it. */
export function linesThatAreLinks(html: string, turn: (line: LinkLine) => string | null): string {
  if (!html.includes("<a ")) return html;
  let out = "";
  let at = 0;
  for (const node of parseDocument(html, { withStartIndices: true, withEndIndices: true }).children as ChildNode[]) {
    if (!isTag(node) || node.name !== "p") continue;
    const inside = node.children.filter((c) => !(isText(c) && !c.data.trim()) && !(isTag(c) && c.name === "br"));
    const [link] = inside;
    if (inside.length !== 1 || !isTag(link) || link.name !== "a" || !link.children.every(isText)) continue;
    const turned = turn({
      href: link.attribs.href ?? "",
      words: link.children.map((c) => (isText(c) ? c.data : "")).join("").trim(),
      link: html.slice(link.startIndex!, link.endIndex! + 1),
    });
    if (turned == null) continue;
    out += html.slice(at, node.startIndex!) + turned;
    at = node.endIndex! + 1;
  }
  return out + html.slice(at);
}
