/**
 * An essay's text, kept in this browser tab while its page has to load again
 * in the middle of a save (components/article-editor.tsx). Taken back once.
 */
import type { EssayAudience } from "@/lib/privacy";

export type UnsavedEssay = {
  /** null: an essay the server hasn't stored yet */
  id: string | null;
  title: string;
  subtitle: string;
  html: string;
  coverId: string | null;
  audience: EssayAudience;
};

const KEY = "publik:unsaved-essay";
/** long enough to find the password again; after that the saved essay is likelier to be right */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** False when the browser won't keep it (a full or blocked store). */
export function keepUnsaved(essay: UnsavedEssay): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...essay, at: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

/** What was kept for this essay, once. Another essay's text stays where it is. */
export function takeUnsaved(id: string | null): UnsavedEssay | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as (UnsavedEssay & { at: number }) | null;
    if (!kept || kept.id !== id) return null;
    sessionStorage.removeItem(KEY);
    return Date.now() - kept.at < MAX_AGE_MS ? kept : null;
  } catch {
    return null;
  }
}

/** It's saved: nothing left to bring back. */
export function forgetUnsaved(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // a blocked store has nothing in it
  }
}
