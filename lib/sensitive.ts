/**
 * Sensitive posts (2026-12-21). Mastodon and most fediverse apps mark a
 * post `sensitive` when it has a content warning or media flagged as
 * sensitive; the warning text is the post's `summary`. By default such
 * posts stay out of her feed and people's pages entirely. With "Show
 * sensitive posts" on they appear blurred behind their warning until she
 * taps Show. Replies and mentions to her always come through, folded.
 */
import { getSetting, setSetting } from "@/lib/settings";
import { stripHtml } from "@/lib/text";

export const SHOW_SENSITIVE_KEY = "show_sensitive";

/** "Show sensitive posts" is on (off unless she turned it on). */
export function showSensitive(): boolean {
  return getSetting(SHOW_SENSITIVE_KEY) === "1";
}

export function setShowSensitive(on: boolean): void {
  setSetting(SHOW_SENSITIVE_KEY, on ? "1" : "0");
}

/** The stored object (JSON-LD) says `sensitive: true`. */
export function sensitiveOf(objectJson: string | null | undefined): boolean {
  if (!objectJson) return false;
  try {
    return (JSON.parse(objectJson) as { sensitive?: unknown }).sensitive === true;
  } catch {
    return false;
  }
}

/** What the fold says: the author's own warning, else a plain label. Null when not sensitive. */
export function warningOf(objectJson: string | null | undefined, summary: string | null | undefined): string | null {
  if (!sensitiveOf(objectJson)) return null;
  return stripHtml(summary ?? "").trim() || "Sensitive content";
}
