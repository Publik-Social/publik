/**
 * What it takes for a text to match a search. All the words have to be in it,
 * anywhere, also inside other words: Swedish writes words together, so "stuga"
 * should find "sommarstuga". A word of one or two letters ("AI") counts only
 * when it stands alone, or it would be found in half of all posts.
 *
 * Typed without accents, a word finds both ("asa" finds Åsa). Typed with
 * them it means them: "får" doesn't find "far".
 */
export const QUERY_MAX = 100;

export type Word = { text: string; accents: boolean; alone: boolean };

const ASCII = /^[\x00-\x7f]*$/;

/** One letter without its accents, in lower case; always as long as it was, so places in the text stay right. */
const foldLetter = (letter: string): string => {
  let bare = folded.get(letter);
  if (bare === undefined) {
    bare = letter.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    if (bare.length !== letter.length) bare = letter;
    if (folded.size < 5000) folded.set(letter, bare);
  }
  return bare;
};
/** a language has few letters: each is worked out once */
const folded = new Map<string, string>();
const lower = (text: string): string => {
  const low = text.toLowerCase();
  return low.length === text.length ? low : text.replace(/[^]/gu, (c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c));
};
const fold = (text: string): string => (ASCII.test(text) ? text.toLowerCase() : lower(text).replace(/[^\x00-\x7f]/gu, foldLetter));

export function searchWords(query: string): Word[] {
  const words = lower(query.slice(0, QUERY_MAX).normalize("NFC")).split(/\s+/).filter(Boolean);
  return [...new Set(words)].slice(0, 10).map((text) => ({ text, accents: fold(text) !== text, alone: [...text].length <= 2 }));
}

const LETTER = /[\p{L}\p{N}]/u;

function placeOf(text: string, word: Word, from = 0): number {
  for (let at = text.indexOf(word.text, from); at >= 0; at = text.indexOf(word.text, at + 1)) {
    if (!word.alone || (!LETTER.test(text[at - 1] ?? "") && !LETTER.test(text[at + word.text.length] ?? ""))) return at;
  }
  return -1;
}

export function matches(text: string, words: Word[]): boolean {
  if (words.length === 0) return false;
  const whole = text.normalize("NFC");
  let low: string | null = null;
  let folded: string | null = null;
  return words.every((w) => placeOf(w.accents ? (low ??= lower(whole)) : (folded ??= fold(whole)), w) >= 0);
}

export type Part = { text: string; hit: boolean };

/** The text cut where the words are, for showing them; with `around`, only a stretch of that length near the first one. */
export function marked(raw: string, words: Word[], around?: number): Part[] {
  const text = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  const low = lower(text);
  const folded = fold(text);
  const hits: [number, number][] = [];
  for (const w of words) {
    const hay = w.accents ? low : folded;
    for (let at = placeOf(hay, w); at >= 0 && hits.length < 200; at = placeOf(hay, w, at + w.text.length)) hits.push([at, at + w.text.length]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  let start = 0;
  let end = text.length;
  if (around && text.length > around) {
    start = Math.max(0, (hits[0]?.[0] ?? 0) - Math.floor(around / 3));
    // from the start of a word
    if (start > 0) start = text.indexOf(" ", start) + 1 || start;
    if (hits[0] && start > hits[0][0]) start = hits[0][0];
    end = Math.min(text.length, start + around);
    if (end < text.length) end = Math.max(text.lastIndexOf(" ", end), hits[0]?.[1] ?? 0, start + 1);
  }
  const out: Part[] = [];
  const add = (part: string, hit: boolean) => part && out.push({ text: part, hit });
  add(start > 0 ? "… " : "", false);
  let last = start;
  for (const [from, to] of hits) {
    if (from < last || from >= end) continue;
    add(text.slice(last, from), false);
    add(text.slice(from, Math.min(to, end)), true);
    last = Math.min(to, end);
  }
  add(text.slice(last, end), false);
  add(end < text.length ? " …" : "", false);
  return out;
}
