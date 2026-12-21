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
