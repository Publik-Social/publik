/**
 * Reading a post's attachments out of its stored JSON. Kept free of other
 * imports so lib/social can use it without pulling in federation.
 */
export type ExtractedMedia = { url: string; type: "image" | "video"; mime: string; alt: string };

/**
 * Media from a stored object JSON (repair + back-fill path). Remote
 * attachments commonly arrive as: {type: Document|Image|Video, url: string,
 * mediaType: "image/…|video/…", name: alt}.
 */
/** An attachment's address: a string, a Link ({href}), or a list of either. */
function hrefOfUrl(value: unknown): string | null {
  if (typeof value === "string") return /^https?:\/\//.test(value) ? value : null;
  if (Array.isArray(value)) return value.map(hrefOfUrl).find((u) => u != null) ?? null;
  if (value && typeof value === "object") return hrefOfUrl((value as { href?: unknown }).href);
  return null;
}

export function mediaFromJson(objectJson: string | null): ExtractedMedia[] {
  if (!objectJson) return [];
  try {
    const obj = JSON.parse(objectJson) as { attachment?: unknown };
    // compacted JSON-LD writes a single attachment as an object, not a list
    const attachments = Array.isArray(obj.attachment) ? obj.attachment : obj.attachment ? [obj.attachment] : [];
    const out: ExtractedMedia[] = [];
    for (const a of attachments as { type?: string; url?: unknown; mediaType?: string; name?: string }[]) {
      const url = hrefOfUrl(a.url);
      if (url == null) continue;
      const mime = a.mediaType ?? "";
      const type: "image" | "video" =
        mime.startsWith("video/") || a.type === "Video" ? "video" : "image";
      out.push({
        url,
        type,
        mime: mime || (type === "video" ? "video/mp4" : "image/*"),
        alt: a.name ?? "",
      });
    }
    return out;
  } catch {
    return [];
  }
}
