/**
 * A short note opened on its own page is set large, as the one thing there.
 * In the feed and on her page it reads at the size of any other post: set as a headline, a passing thought looked
 * like an announcement, and that made writing one harder.
 * Short = one or two lines of thought: at most 140 characters, one break.
 */
export function isShortNote(text: string | null | undefined): boolean {
  if (!text) return false;
  const t = text.trim();
  return t.length > 0 && t.length <= 140 && (t.match(/\n/g) ?? []).length <= 1;
}

/** Every note, caption and reply in a list: the same serif as essays, at reading size.
 * (Notes and essays share one reading voice; Geist is
 * only for what you operate.) */
export const NOTE_CLASS = "font-serif text-[17px] leading-[1.5] sm:text-[18px]";
