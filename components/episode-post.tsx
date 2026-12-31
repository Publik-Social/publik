import Link from "next/link";
import { ListenButton, PlayFrom } from "@/components/listen-button";
import type { Track } from "@/lib/player";
import { formatLength } from "@/lib/time-code";

/** What a post about an episode needs, wherever the episode comes from. */
export type EpisodePostProps = {
  track: Track;
  number: number;
  title: string;
  show: string;
  seconds: number | null;
  lead: "text" | "picture";
  quote: string | null;
  quoteAt: number | null;
  picture: { url: string; alt: string } | null;
  /** the episode's page */
  href: string;
};

/**
 * An episode in a feed or an archive. It opens with what its maker chose: a
 * line from the episode, or a picture. The title and Listen follow.
 * `kicker` is off where the line above the post already says Episode 12.
 */
export function EpisodePost({ episode: e, kicker = true }: { episode: EpisodePostProps; kicker?: boolean }) {
  const quote = e.lead === "text" ? e.quote : null;
  const picture = e.lead === "picture" ? e.picture : null;
  return (
    <div className={kicker ? "mt-1" : "mt-3"}>
      {kicker && (
        <p className="font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">{episodeKicker(e.number, e.seconds)}</p>
      )}
      <Link href={e.href} className="group block">
        {quote && (
          <span className="mt-2 block pl-[0.4em] font-serif text-[25px] leading-[1.18] tracking-[-0.018em] text-pretty italic -indent-[0.4em] sm:text-[29px]">
            “{quote}”
          </span>
        )}
        {picture && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={picture.url} alt={picture.alt} loading="lazy" className="mt-2.5 max-h-[420px] w-full rounded-(--r-media) bg-muted object-cover" />
        )}
        {quote || picture ? (
          <span className="mt-3 block text-[15px] leading-snug font-semibold group-hover:underline">{e.title}</span>
        ) : (
          <span className="mt-2 block font-serif text-[25px] leading-[1.1] tracking-[-0.02em] text-balance group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 sm:text-[29px]">
            {e.title}
          </span>
        )}
        <span className="mt-0.5 block text-[14px] text-muted-foreground">{e.show}</span>
      </Link>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <ListenButton track={e.track} />
        {quote && e.quoteAt != null && (
          <PlayFrom track={e.track} at={e.quoteAt}>
            Hear this line
          </PlayFrom>
        )}
      </div>
    </div>
  );
}

/** "Episode 12 · 38 min" */
export function episodeKicker(number: number, seconds: number | null): string {
  return `Episode ${number}${seconds ? ` · ${formatLength(seconds)}` : ""}`;
}
