import type { MediaRow } from "@/lib/posts";

/** A clip (or photo) taller than it is wide, when its size is known. */
export function isPortrait(m: Pick<MediaRow, "width" | "height"> | null | undefined): boolean {
  return Boolean(m?.width && m?.height && m.height > m.width);
}

/** The frame for a video in a card or the archive: 16:9, or 4:5 for a portrait clip. */
export function videoFrame(m: Pick<MediaRow, "width" | "height"> | null | undefined): string {
  return isPortrait(m) ? "aspect-[4/5]" : "aspect-video";
}
