/**
 * Languages (2026-12-21). Every fediverse post can say what language it is
 * in (contentMap: {"sv": "…"}). She lists the languages she reads; posts
 * labelled with another language stay out of her feed. Posts with no
 * label always show, since many servers never send one. Her own posts go
 * out labelled with the language she picked when writing.
 */
import { getSetting, setSetting } from "@/lib/settings";
import { normalizeLanguage } from "@/lib/language-list";

const READ_KEY = "read_languages";
const LAST_KEY = "last_post_language";

/** The languages she reads, in her order. Empty: every language shows. */
export function readLanguages(): string[] {
  return (getSetting(READ_KEY) ?? "")
    .split(",")
    .map(normalizeLanguage)
    .filter((c, i, all): c is string => c != null && all.indexOf(c) === i);
}

export function setReadLanguages(codes: string[]): void {
  setSetting(READ_KEY, codes.map(normalizeLanguage).filter((c, i, all) => c && all.indexOf(c) === i).join(","));
}

/** The language a new post starts in: the one she used last, else the first she reads. */
export function defaultPostLanguage(): string | null {
  return normalizeLanguage(getSetting(LAST_KEY)) ?? readLanguages()[0] ?? null;
}

export function rememberPostLanguage(code: string | null): void {
  const c = normalizeLanguage(code);
  if (c) setSetting(LAST_KEY, c);
}

/** What a stored post (JSON-LD) says it is written in: its contentMap's first language, else none. */
export function languageOf(objectJson: string | null | undefined): string | null {
  if (!objectJson) return null;
  try {
    const o = JSON.parse(objectJson) as { contentMap?: unknown; nameMap?: unknown; summaryMap?: unknown };
    for (const map of [o.contentMap, o.nameMap, o.summaryMap]) {
      if (map && typeof map === "object") {
        for (const key of Object.keys(map)) {
          const c = normalizeLanguage(key);
          if (c) return c;
        }
      }
    }
  } catch {}
  return null;
}

/** Whether a post in this language belongs in her feed. */
export function readsLanguage(code: string | null, reading: string[] = readLanguages()): boolean {
  return code == null || reading.length === 0 || reading.includes(code);
}
