/**
 * What she had begun in the post box, on its way to the story or essay
 * editor. The files stay in memory: a page can only open the photo picker
 * during a tap, so they can't be picked again for her.
 *
 * The box keeps its words until the story or essay is really there, so
 * going back finds them as they were.
 */
export type Begun = { text: string; files: File[] };
/** which box it came from: the feed's, the one on her own page, or the full window */
export type Box = "feed" | "own" | "full";

/** the full window's text, kept while she's away from it */
export const DRAFT_KEY = "publik:compose-draft";

let waiting: (Begun & { from: Box }) | null = null;
const kept = new Map<Box, Begun>();
const USED = "publik:handed-used";

export function handOver(from: Box, begun: Begun): void {
  waiting = begun.text.trim() || begun.files.length > 0 ? { ...begun, from } : null;
  if (waiting) kept.set(from, begun);
}

/** The editor collects it, once. */
export function takeHanded(): (Begun & { from: Box }) | null {
  const it = waiting;
  waiting = null;
  return it;
}

/** The story is shared or the essay is saved: the box can let go of its copy. */
export function handedUsed(from: Box): void {
  kept.delete(from);
  if (from === "full") localStorage.removeItem(DRAFT_KEY);
  window.dispatchEvent(new CustomEvent(USED, { detail: from }));
}

/** She came back without finishing: what the box held. */
export function takeKept(from: Box): Begun | null {
  const it = kept.get(from) ?? null;
  kept.delete(from);
  return it;
}

export function onHandedUsed(from: Box, then: () => void): () => void {
  const listen = (e: Event) => {
    if ((e as CustomEvent<Box>).detail === from) then();
  };
  window.addEventListener(USED, listen);
  return () => window.removeEventListener(USED, listen);
}
