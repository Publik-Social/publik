type Sized = { width?: number | null; height?: number | null };

/** A clip (or photo) taller than it is wide, when its size is known. */
export function isPortrait(m: Sized | null | undefined): boolean {
  return Boolean(m?.width && m?.height && m.height > m.width);
}

/** The frame for a video in a card or the archive: 16:9, or 4:5 for a portrait clip. */
export function videoFrame(m: Sized | null | undefined): string {
  return isPortrait(m) ? "aspect-[4/5]" : "aspect-video";
}

/** The Video tab's two grids: wide clips two across, upright ones (reels) three across, or four where there's room. */
export const CLIP_GRIDS = [
  { upright: false, grid: "grid-cols-2", tile: "aspect-video" },
  { upright: true, grid: "grid-cols-3 sm:grid-cols-4", tile: "aspect-[9/16]" },
] as const;
