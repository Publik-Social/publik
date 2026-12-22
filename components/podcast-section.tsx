import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { ListenButton } from "@/components/listen-button";
import { PodcastAppButton } from "@/components/podcast-app-button";
import { RichText } from "@/components/rich-text";
import type { Track } from "@/lib/player";
import { formatLength } from "@/lib/time-code";

export type SectionEpisode = { id: string; number: number; title: string; href: string; at: string | null; seconds: number | null; followersOnly?: boolean; track: Track };

const day = (iso: string) => {
  const at = new Date(iso);
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: at.getUTCFullYear() === new Date().getUTCFullYear() ? undefined : "numeric", timeZone: "UTC" });
};

/** The Podcast tab, on her page and on another Publik's seen from here: the show, then its newest episodes. */
export function PodcastSection({
  title,
  about,
  cover,
  feed,
  episodes,
  internal,
  more,
  children,
}: {
  title: string;
  about: string;
  cover: string;
  /** for podcast apps; none before the first public episode */
  feed: string | null;
  episodes: SectionEpisode[];
  /** signed in: people's names in the text open in Publik */
  internal: boolean;
  /** where every episode is */
  more: { href: string; label: string; external?: boolean };
  /** stands in for the episodes while there are none */
  children?: ReactNode;
}) {
  return (
    <>
      <header className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-x-5 gap-y-5 @lg:grid-cols-[168px_minmax(0,1fr)] @lg:gap-x-7">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover} alt="" referrerPolicy="no-referrer" className="aspect-square w-full rounded-(--r-media) object-cover ring-1 ring-border @lg:row-span-2 @lg:self-start" />
        <h2 className="font-serif text-[30px] leading-[1.05] tracking-[-0.02em] text-balance @lg:self-end @lg:text-[38px]">{title}</h2>
        <div className="@max-lg:col-span-2 @lg:self-start">
          <p className="max-w-[56ch] font-serif text-[18px] leading-[1.45] whitespace-pre-line text-ink-2">
            <RichText text={about} internal={internal} />
          </p>
          {episodes.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              <ListenButton track={episodes[0].track} label="Listen to the latest" />
              {feed && <PodcastAppButton feed={feed} show={title} size="default" />}
            </div>
          )}
        </div>
      </header>

      {episodes.length === 0 ? (
        children
      ) : (
        <>
          <ol className="mt-7 border-t">
            {episodes.map((e) => (
              <li key={e.id} className="flex items-center gap-3 border-b py-4 @lg:gap-5">
                <span className="w-8 shrink-0 self-start pt-0.5 font-serif text-[21px] leading-none text-muted-foreground tabular-nums">{e.number}</span>
                <div className="min-w-0 flex-1">
                  <Link href={e.href} className="font-serif text-[21px] leading-[1.15] tracking-[-0.015em] hover:underline hover:decoration-1 hover:underline-offset-4">
                    {e.title}
                  </Link>
                  <p className="mt-1 text-[13.5px] text-muted-foreground">
                    {[e.at && day(e.at), e.seconds ? formatLength(e.seconds) : null, e.followersOnly ? "Followers only" : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <ListenButton track={e.track} variant="secondary" compact />
              </li>
            ))}
          </ol>
          {more.external ? (
            <a href={more.href} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-1 text-[14.5px] font-medium text-highlight hover:underline">
              {more.label} <ExternalLink className="size-3.5" />
            </a>
          ) : (
            <Link href={more.href} className="mt-5 inline-block text-[14.5px] font-medium text-highlight hover:underline">
              {more.label}
            </Link>
          )}
        </>
      )}
    </>
  );
}
