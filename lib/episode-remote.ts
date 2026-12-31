/** Other people's episodes and audio, in the shape the components draw. Safe for client bundles. */
import type { EpisodePostProps } from "@/components/episode-post";
import type { EpisodeCard } from "@/lib/episode-note";
import type { Track } from "@/lib/player";

/** `internal`: signed in, where other people's episodes open in Publik. */
export function remoteEpisode(objectUri: string, card: EpisodeCard, internal = true): EpisodePostProps {
  const href = internal ? listenHref(objectUri) : card.url;
  return {
    track: { key: objectUri, src: card.audio, title: card.title, by: card.show, href, image: card.picture, seconds: card.seconds },
    number: card.number,
    title: card.title,
    show: card.show,
    seconds: card.seconds,
    lead: card.lead,
    quote: card.quote,
    quoteAt: card.quoteAt,
    picture: card.picture ? { url: card.picture, alt: "" } : null,
    href,
  };
}

export const listenHref = (objectUri: string) => `/listen?uri=${encodeURIComponent(objectUri)}`;

/** Audio in an ordinary post, from Mastodon or a podcast host: its name when it has one. */
export function plainTrack(objectUri: string, media: { url: string; alt: string }, by: string): Track {
  return { key: `${objectUri}#${media.url}`, src: media.url, title: media.alt || "Audio", by, href: objectUri, image: null, seconds: null };
}
