import type { ReactNode } from "react";
import { EpisodePlayer } from "@/components/episode-player";
import { episodeKicker, type EpisodePostProps } from "@/components/episode-post";
import { MomentButton } from "@/components/listen-button";
import { frame } from "@/components/page-frame";
import type { ReplyTarget } from "@/components/reply-at";
import { RichText } from "@/components/rich-text";
import type { Track } from "@/lib/player";
import { splitTimes } from "@/lib/time-code";

/**
 * An episode's page, hers or someone else's. The page is the player: there
 * is no other, larger one. On wide screens the picture stands beside it.
 */
export function EpisodePage({
  episode: e,
  notes,
  internal,
  start,
  url,
  replyTo,
  aside,
  banner,
  children,
}: {
  episode: EpisodePostProps;
  notes: string;
  /** signed in: people in the notes open in Publik */
  internal: boolean;
  start: number | null;
  url: string | null;
  replyTo: ReplyTarget | null;
  /** after the kicker: followers only, downloads */
  aside?: ReactNode;
  /** above the player: what this episode has for whoever is reading */
  banner?: ReactNode;
  /** below the notes: replies, follow */
  children?: ReactNode;
}) {
  return (
    <main className={`${frame} pt-6 sm:pt-12`}>
      <article className="lg:grid lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-14">
        {e.picture && (
          <div className={`lg:sticky lg:top-24 lg:block lg:self-start ${e.lead === "picture" ? "mb-5" : "max-lg:hidden"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={e.picture.url} alt={e.picture.alt} className="max-h-[46vh] w-full rounded-(--r-media) bg-muted object-cover lg:max-h-[560px]" />
          </div>
        )}
        <div className={`min-w-0 max-w-(--measure) ${e.picture ? "" : "lg:col-span-2 lg:mx-auto lg:w-full"}`}>
          <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
            <span className="text-highlight">{episodeKicker(e.number, e.seconds)}</span>
            {aside}
          </p>
          <h1 className="mt-2.5 mb-6 font-serif text-[36px] leading-[1.04] tracking-[-0.022em] text-balance sm:text-[48px]">{e.title}</h1>
          {banner}
          <EpisodePlayer track={e.track} start={start} url={url} replyTo={replyTo} />
          {e.quote && (
            <blockquote className="mt-8 border-t pt-6 pl-[0.4em] font-serif text-[23px] leading-[1.25] tracking-[-0.015em] text-pretty italic -indent-[0.4em]">
              “{e.quote}”{e.quoteAt != null && <span className="not-italic"> <MomentButton track={e.track} at={e.quoteAt} /></span>}
            </blockquote>
          )}
          {notes && <Notes text={notes} track={e.track} internal={internal} className={e.quote ? "mt-6" : "mt-8 border-t pt-6"} />}
          {children}
        </div>
      </article>
    </main>
  );
}

/** Show notes, with the times in them as buttons. */
function Notes({ text, track, internal, className }: { text: string; track: Track; internal: boolean; className: string }) {
  return (
    <div className={`space-y-[0.8em] font-serif text-[18px] leading-[1.5] text-pretty break-words ${className}`}>
      {text.split(/\n\s*\n+/).map((p, i) => (
        <p key={i} className="whitespace-pre-line">
          {splitTimes(p.trim()).map((part, j) =>
            typeof part === "string" ? <RichText key={j} text={part} internal={internal} /> : <MomentButton key={j} track={track} at={part.at} label={part.label} />,
          )}
        </p>
      ))}
    </div>
  );
}

/** A heading over an ink rule, as on the reading pages. */
export function EpisodeSection({ id, title, aside, children }: { id?: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-label={title} className="mt-11 scroll-mt-24">
      <div className="flex items-baseline justify-between gap-3 border-b border-foreground pb-3">
        <h2 className="font-serif text-[28px] leading-none tracking-[-0.02em]">{title}</h2>
        {aside && <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
