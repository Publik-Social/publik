/**
 * Video links in post text (YouTube, Vimeo, PeerTube) and how to play them
 * without tracking readers: nothing loads from the video site until the
 * reader presses play, and then only from its privacy player
 * (youtube-nocookie.com, Vimeo with dnt=1). Titles and thumbnails come
 * through our own server (/api/video), so the video site never sees who
 * scrolled past.
 */

export type VideoLink = {
  provider: "youtube" | "vimeo" | "peertube";
  id: string;
  /** the address as written in the post */
  url: string;
  /** the player to load in an iframe once the reader presses play */
  embed: string;
  /** "YouTube", "Vimeo" or the PeerTube server's name */
  site: string;
  /** a YouTube Short: tall, not wide */
  tall: boolean;
};

const URL_IN_TEXT = /https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g;
const YT_ID = /^[\w-]{11}$/;
const PEERTUBE_ID = /^([1-9A-HJ-NP-Za-km-z]{22}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** "1h2m3s", "90s" or "90" → seconds; anything else → 0 */
function seconds(t: string | null): number {
  if (!t) return 0;
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/** One address → a playable video, or null when it isn't one we know. */
export function parseVideoUrl(raw: string): VideoLink | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);

  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be") {
    let id: string | undefined;
    let tall = false;
    if (host === "youtu.be") id = parts[0];
    else if (parts[0] === "watch") id = u.searchParams.get("v") ?? undefined;
    else if (["embed", "shorts", "live", "v"].includes(parts[0])) {
      id = parts[1];
      tall = parts[0] === "shorts";
    }
    if (!id || !YT_ID.test(id)) return null;
    const start = seconds(u.searchParams.get("t") ?? u.searchParams.get("start"));
    return {
      provider: "youtube",
      id,
      url: raw,
      embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${start ? `&start=${start}` : ""}`,
      site: "YouTube",
      tall,
    };
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    // vimeo.com/123, vimeo.com/channels/x/123, player.vimeo.com/video/123; an
    // unlisted video's hash comes after the id (vimeo.com/123/abcdef)
    const at = parts.findIndex((p) => /^\d{5,12}$/.test(p));
    if (at < 0) return null;
    const id = parts[at];
    const hash = parts[at + 1] && /^[0-9a-f]{6,20}$/i.test(parts[at + 1]) ? parts[at + 1] : u.searchParams.get("h");
    return {
      provider: "vimeo",
      id,
      url: raw,
      embed: `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1${hash ? `&h=${hash}` : ""}`,
      site: "Vimeo",
      tall: false,
    };
  }

  // PeerTube, on any server: /w/<short id> or /videos/watch/<uuid>
  const peertube =
    (parts.length === 2 && parts[0] === "w" && PEERTUBE_ID.test(parts[1]) && parts[1]) ||
    (parts.length === 3 && parts[0] === "videos" && parts[1] === "watch" && PEERTUBE_ID.test(parts[2]) && parts[2]);
  if (peertube && u.protocol === "https:" && !u.port) {
    const start = seconds(u.searchParams.get("start"));
    return {
      provider: "peertube",
      id: peertube,
      url: raw,
      embed: `https://${u.hostname}/videos/embed/${peertube}?autoplay=1${start ? `&start=${start}` : ""}`,
      site: u.hostname.replace(/^www\./, ""),
      tall: false,
    };
  }
  return null;
}

/** The first video address in a post's text, or null. */
export function findVideoLink(text: string | null | undefined): VideoLink | null {
  if (!text) return null;
  for (const m of text.matchAll(URL_IN_TEXT)) {
    const v = parseVideoUrl(m[0]);
    if (v) return v;
  }
  return null;
}
