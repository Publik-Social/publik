/** Her own episodes in the shape the components draw (other people's: lib/episode-remote). */
import type { EpisodePostProps } from "@/components/episode-post";
import { getShow, origin, pictureOf, playPath } from "@/lib/podcast";
import type { Post } from "@/lib/posts";
import { getProfile } from "@/lib/profile";

export function ownEpisode(post: Post): EpisodePostProps | null {
  const e = post.episode;
  if (!e) return null;
  const show = getShow()?.title ?? getProfile().name;
  const picture = pictureOf(post);
  const title = post.title ?? "Untitled";
  const href = `/podcast/${e.number}`;
  return {
    track: { key: `${origin()}/posts/${post.id}`, src: playPath(post), title, by: show, href, image: picture?.path ?? null, seconds: e.seconds || null },
    number: e.number,
    title,
    show,
    seconds: e.seconds || null,
    lead: e.lead,
    quote: e.quote,
    quoteAt: e.quote_at,
    picture: picture && { url: picture.path, alt: picture.alt },
    href,
  };
}
