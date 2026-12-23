/**
 * The line in an essay that says "The rest is for supporters". In a draft it
 * is part of the text, as <hr data-supporters="true">. When the essay is
 * published for supporters the text is cut there: posts.content_html keeps
 * only the opening, and posts.rest_html the rest. Everything that shows or
 * sends essays reads content_html, so none of it can give the rest away;
 * the few places meant for supporters or for her ask for it by name.
 *
 * Input must already be sanitized (lib/articles), so tags are balanced.
 */
export const SUPPORTERS_LINE = '<hr data-supporters="true" />';
const LINE = /<hr data-supporters="true"\s*\/?>/;
const LINES = new RegExp(LINE, "g");

export const hasSupportersLine = (html: string) => LINE.test(html);
export const withoutSupportersLine = (html: string) => html.replace(LINES, "");

/** paragraphs readers get when she hasn't drawn the line herself */
const OPENING_PARAGRAPHS = 2;

/** The outermost elements of the essay, in order. */
function blocks(html: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (const tag of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*>/gi)) {
    const end = tag.index + tag[0].length;
    if (tag[1]) depth--;
    else if (!/^(br|hr|img)$/i.test(tag[2])) depth++;
    if (depth === 0) {
      out.push(html.slice(from, end));
      from = end;
    }
  }
  if (html.slice(from).trim()) out.push(html.slice(from));
  return out;
}

/**
 * Cut at the line. One that ended up inside a quote or a list cuts before
 * it: never show more than she meant to. Without a line, the first two
 * paragraphs are the opening, and always something is left for supporters.
 */
export function cutAtLine(html: string): { opening: string; rest: string } {
  const all = blocks(html);
  let at = all.findIndex(hasSupportersLine);
  if (at < 0) {
    let paragraphs = 0;
    at = 0;
    while (at < all.length - 1 && paragraphs < OPENING_PARAGRAPHS) if (/^\s*<p[\s>]/.test(all[at++])) paragraphs++;
  }
  const join = (part: string[]) => withoutSupportersLine(part.join("")).trim();
  return { opening: join(all.slice(0, at)), rest: join(all.slice(at)) };
}
