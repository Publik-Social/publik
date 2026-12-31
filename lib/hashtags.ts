/**
 * The pile of hashtags many posts end with ("… #film #stockholm #35mm
 * #kodak"). Mastodon (4.2+) lifts a closing all-hashtag paragraph out of
 * the text into a small line under the post; this does the same. Tags in
 * the middle of a sentence stay where they are: they're part of what was
 * written. Client-safe.
 */
const TAG = /^#[\p{L}\p{N}_]+$/u;
/** an inline run at the very end only counts from this many tags ("I love #cats" stays) */
const INLINE_MIN = 3;

export function splitTrailingHashtags(text: string): { text: string; tags: string[] } {
  const lines = text.replace(/\s+$/, "").split("\n");
  const tags: string[] = [];
  // whole closing lines that are nothing but hashtags
  while (lines.length > 0) {
    const words = lines[lines.length - 1].trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.pop();
      continue;
    }
    if (!words.every((w) => TAG.test(w))) break;
    tags.unshift(...words);
    lines.pop();
  }
  // a long run of tags closing the last sentence's line
  if (lines.length > 0) {
    const words = lines[lines.length - 1].split(/(\s+)/);
    let i = words.length;
    let count = 0;
    while (i > 0) {
      const w = words[i - 1];
      if (/^\s*$/.test(w)) i--;
      else if (TAG.test(w)) {
        count++;
        i--;
      } else break;
    }
    if (count >= INLINE_MIN && i > 0) {
      tags.unshift(...words.slice(i).filter((w) => TAG.test(w)));
      lines[lines.length - 1] = words.slice(0, i).join("").trimEnd();
    }
  }
  const rest = lines.join("\n").replace(/\s+$/, "");
  // a post that is only hashtags keeps them as its text
  if (tags.length === 0 || !rest.trim()) return { text, tags: [] };
  // tags already in the text don't need repeating underneath
  const inText = new Set((rest.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((t) => t.toLowerCase()));
  const seen = new Set<string>();
  const unique = tags.filter((t) => {
    const k = t.toLowerCase();
    if (inText.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { text: rest, tags: unique };
}

/**
 * A hashtag anywhere in a text, by Mastodon's rules: at least one letter
 * ("#1" is a number), and not the end of an address or a word ("page#top").
 * The same rule decides what other servers are told, what is a link and what
 * a hashtag's page finds.
 */
const HASHTAG = /(?<![=/)&#\p{L}\p{N}_])#[\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*/gu;

/** One hashtag with its #, and nothing else. */
export const isHashtag = (word: string): boolean => word.match(HASHTAG)?.[0] === word;

/**
 * What makes two hashtags the same: capitals and accents don't count, so
 * #Malmö, #malmö and #malmo are one, as on Mastodon.
 */
export const tagKey = (tag: string): string => tag.replace(/^#/, "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** A hashtag's page. */
export const tagHref = (tag: string): string => `/tags/${encodeURIComponent(tag.replace(/^#/, "").normalize("NFC"))}`;

/** Every hashtag in a text, as first written, each once. */
export function hashtagsIn(text: string): string[] {
  const seen = new Map<string, string>();
  for (const [tag] of text.matchAll(HASHTAG)) if (!seen.has(tagKey(tag))) seen.set(tagKey(tag), tag);
  return [...seen.values()];
}

/** Whether a text has this hashtag (a tagKey). SQL knows it as has_tag (db/client.ts). */
export const hasHashtag = (text: string | null, key: string): boolean =>
  text != null && text.includes("#") && [...text.matchAll(HASHTAG)].some(([tag]) => tagKey(tag) === key);

/** A text cut into its hashtags and what stands between them. */
export function splitHashtags(text: string): { text: string; tag: boolean }[] {
  const out: { text: string; tag: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(HASHTAG)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), tag: false });
    out.push({ text: m[0], tag: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), tag: false });
  return out;
}

/** Sanitized HTML with its hashtags as links. Links and code stay as they are. */
export function linkHashtags(html: string, link: (tag: string) => string = (tag) => `<a href="${tagHref(tag)}" rel="tag">${tag}</a>`): string {
  if (!html.includes("#")) return html;
  let closed = 0;
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      const mark = /^<(\/?)(?:a|code|pre)[\s>]/i.exec(part);
      if (mark) closed += mark[1] ? -1 : 1;
      if (part.startsWith("<") || closed > 0) return part;
      // "&amp;#x" is her own "&#x", not a hashtag
      return part.replace(HASHTAG, (tag, at: number) => (part.slice(0, at).endsWith("&amp;") ? tag : link(tag)));
    })
    .join("");
}
