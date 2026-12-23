type Sized = { width?: number | null; height?: number | null };

/** A clip (or photo) taller than it is wide, when its size is known. */
export function isPortrait(m: Sized | null | undefined): boolean {
  return Boolean(m?.width && m?.height && m.height > m.width);
}

/** The tab a post from elsewhere belongs under: its kind, or "reel" for an upright clip. */
export function tabOf(item: { kind: string | null; media_json: string | null }): string | null {
  if (item.kind !== "video") return item.kind;
  try {
    const media = JSON.parse(item.media_json ?? "[]") as (Sized & { type?: string })[];
    return isPortrait(media.find((m) => m.type === "video")) ? "reel" : "video";
  } catch {
    return "video";
  }
}

/** The frame for a video in a card or the archive: 16:9, or 4:5 for a portrait clip. */
export function videoFrame(m: Sized | null | undefined): string {
  return isPortrait(m) ? "aspect-[4/5]" : "aspect-video";
}
