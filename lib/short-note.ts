/**
 * Design round 3: a short note with nothing attached reads as a line of
 * type, so it is set in the serif at headline size instead of body text.
 * Short = one or two lines of thought: at most 140 characters, one break.
 */
export function isShortNote(text: string | null | undefined): boolean {
  if (!text) return false;
  const t = text.trim();
  return t.length > 0 && t.length <= 140 && (t.match(/\n/g) ?? []).length <= 1;
}

/** Tailwind classes for that headline setting (feed and archive alike). */
export const SHORT_NOTE_CLASS = "font-serif text-[25px] leading-[1.18] tracking-[-0.018em] text-balance";
