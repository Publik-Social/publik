/**
 * Reading a post's attachments out of its stored JSON. Kept free of other
 * imports so lib/social can use it without pulling in federation.
 */
export type ExtractedMedia = { url: string; type: "image" | "video" | "audio"; mime: string; alt: string; width?: number; height?: number };

const VIDEO_EXT = /\.(mp4|m4v|webm|mov|ogv)(\?|#|$)/i;
const AUDIO_EXT = /\.(mp3|m4a|ogg|oga|opus|wav|flac|aac)(\?|#|$)/i;

/** A width or height the other server named, when it is one. */
const sizeOf = (v: unknown) => (typeof v === "number" && v > 0 ? Math.round(v) : undefined);

type Candidate = { href: string; mime: string };

/**
 * An attachment's address: a string, a Link ({href, mediaType}), or a list
 * of either (Pleroma/Akkoma send a list of Links). A Link's own mediaType
 * counts, since some servers put it there instead of on the attachment.
 */
function candidatesOf(value: unknown): Candidate[] {
  if (typeof value === "string") return /^https?:\/\//.test(value) ? [{ href: value, mime: "" }] : [];
  if (Array.isArray(value)) return value.flatMap(candidatesOf);
  if (value && typeof value === "object") {
    const v = value as { href?: unknown; mediaType?: unknown };
    const mime = typeof v.mediaType === "string" ? v.mediaType : "";
    return candidatesOf(v.href).map((c) => ({ ...c, mime: c.mime || mime }));
  }
  return [];
}

/**
 * Image, video, audio, or something a feed can't show (PDFs…). The type is
 * read from the mediaType first, then the attachment's type, then the file
 * name: Mastodon sends videos and GIFs (as mp4) as "Document", and putting
 * one of those in an <img> is what left broken pictures in the feed.
 */
function kindOf(attType: string, mime: string, href: string): "image" | "video" | "audio" | null {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime) return null; // application/…
  if (attType === "Audio") return "audio";
  if (attType === "Video" || VIDEO_EXT.test(href)) return "video";
  if (AUDIO_EXT.test(href)) return "audio";
  return "image";
}

/**
 * Media from a stored object JSON. Remote attachments commonly arrive as
 * {type: Document|Image|Video, url: string, mediaType: "image/…|video/…",
 * name: alt}; anything that is no picture, video or audio is left out.
 */
export function mediaFromJson(objectJson: string | null): ExtractedMedia[] {
  if (!objectJson) return [];
  try {
    const obj = JSON.parse(objectJson) as { attachment?: unknown } & Record<string, unknown>;
    // compacted JSON-LD writes a single attachment as an object, not a list
    const attachments = Array.isArray(obj.attachment) ? obj.attachment : obj.attachment ? [obj.attachment] : [];
    const out: ExtractedMedia[] = [];
    for (const a of attachments as { type?: unknown; url?: unknown; href?: unknown; mediaType?: unknown; name?: unknown; width?: unknown; height?: unknown }[]) {
      if (!a || typeof a !== "object") continue;
      const attType = typeof a.type === "string" ? a.type : "";
      // profile-style fields and links to pages are not media
      if (attType === "PropertyValue" || (attType === "Link" && a.url == null && typeof a.mediaType !== "string")) continue;
      const own = typeof a.mediaType === "string" ? a.mediaType : "";
      const candidates = candidatesOf(a.url ?? a.href).map((c) => ({ ...c, mime: own || c.mime }));
      // with several addresses, take the first one a feed can show
      const pick = candidates
        .map((c) => ({ ...c, type: kindOf(attType, c.mime, c.href) }))
        .find((c) => c.type != null);
      if (!pick || pick.type == null) continue;
      out.push({
        url: pick.href,
        type: pick.type,
        mime: pick.mime || { video: "video/mp4", audio: "audio/mpeg", image: "image/*" }[pick.type],
        alt: typeof a.name === "string" ? a.name : "",
        // most servers name a clip's size, which says whether it is upright
        width: sizeOf(a.width),
        height: sizeOf(a.height),
      });
    }
    return out.length > 0 ? out : ownClip(obj);
  } catch {
    return [];
  }
}

/**
 * A video post from another Publik is a Video itself, with the clip as its
 * address and no attachments. PeerTube's name a page and a list of links
 * there instead, and are left alone.
 */
function ownClip(obj: Record<string, unknown>): ExtractedMedia[] {
  const { type, url, mediaType, image } = obj;
  if (type !== "Video" || typeof url !== "string" || !/^https?:\/\//.test(url)) return [];
  if (typeof mediaType !== "string" || !mediaType.startsWith("video/")) return [];
  const clip: ExtractedMedia = { url, type: "video", mime: mediaType, alt: "", width: sizeOf(obj.width), height: sizeOf(obj.height) };
  const still = image && typeof image === "object" ? candidatesOf((image as { url?: unknown }).url)[0] : undefined;
  return still ? [clip, { url: still.href, type: "image", mime: "image/*", alt: "" }] : [clip];
}

/** The feed kind for a post with these media: any clip makes it a video post, any audio an audio post. */
export function kindForMedia(media: ExtractedMedia[], fallback: string | null): string | null {
  if (media.some((m) => m.type === "video")) return "video";
  if (media.some((m) => m.type === "audio")) return "episode";
  if (media.length > 0 && (fallback == null || fallback === "note")) return "photo";
  return fallback;
}
