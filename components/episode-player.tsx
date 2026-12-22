"use client";

import { useEffect, useState } from "react";
import { Check, Link2, Pause, Play } from "lucide-react";
import { ReplyAtButton, type ReplyTarget } from "@/components/reply-at";
import { Button } from "@/components/ui/button";
import { nextRate, play, seek, setPage, skip, toggle, usePlayer, type Track } from "@/lib/player";
import { formatLength, formatTime } from "@/lib/time-code";

/**
 * The player, set in the episode's own page: where you are in large type, a
 * line to drag, and buttons that say what they do.
 */
export function EpisodePlayer({ track, start, url, replyTo }: { track: Track; /** a moment the link named */ start: number | null; /** what Copy link copies */ url: string | null; replyTo: ReplyTarget | null }) {
  const mine = usePlayer((s) => s.track?.key === track.key);
  const playing = usePlayer((s) => s.playing && s.track?.key === track.key);
  const ended = usePlayer((s) => s.ended && s.track?.key === track.key);
  const failed = usePlayer((s) => s.failed && s.track?.key === track.key);
  const rate = usePlayer((s) => s.rate);
  const place = usePlayer((s) => Math.floor(s.track?.key === track.key ? s.time : (s.places[track.key] ?? 0)));
  const length = usePlayer((s) => (s.track?.key === track.key && s.duration) || 0) || track.seconds || 0;
  /** where to start, chosen before this episode is in the player */
  const [cue, setCue] = useState(start);
  const time = mine && cue == null ? place : (cue ?? place);

  useEffect(() => {
    setPage(track.key);
    return () => setPage(null);
  }, [track.key]);

  const go = (to: number) => {
    const at = Math.max(0, length ? Math.min(to, length) : to);
    if (mine) {
      setCue(null);
      seek(at);
    } else setCue(at);
  };
  const press = () => {
    if (cue != null) play(track, cue);
    else toggle(track);
    setCue(null);
  };

  return (
    <section aria-label="Player">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-serif text-[64px] leading-[0.9] tracking-[-0.045em] tabular-nums sm:text-[76px]" style={{ fontVariantNumeric: "lining-nums tabular-nums" }}>
          {formatTime(time)}
        </span>
        {length > 0 && <span className="text-[15px] text-muted-foreground">of {formatLength(length)}</span>}
      </div>
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.floor(length))}
        value={Math.min(time, Math.max(1, Math.floor(length)))}
        disabled={!length}
        onChange={(e) => go(Number(e.target.value))}
        aria-label="Place in the episode"
        aria-valuetext={`${formatTime(time)} of ${formatTime(length)}`}
        className="scrub mt-4"
        style={{ "--at": length ? Math.min(1, time / length) : 0 } as React.CSSProperties}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="lg" onClick={press}>
          {playing ? <Pause className="size-4 fill-current" strokeWidth={0} /> : <Play className="size-4 fill-current" strokeWidth={0} />}
          {playing ? "Pause" : time >= 5 && !ended ? "Continue" : "Listen"}
        </Button>
        <Button type="button" size="lg" variant="secondary" className="px-2.5 sm:px-3.5" onClick={() => (mine ? skip(-15) : go(time - 15))}>
          Back 15
        </Button>
        <Button type="button" size="lg" variant="secondary" className="px-2.5 sm:px-3.5" onClick={() => (mine ? skip(30) : go(time + 30))}>
          Skip 30
        </Button>
        <Button type="button" size="lg" variant="secondary" className="min-w-[52px] px-2 sm:min-w-[58px] sm:px-3 tabular-nums max-sm:ml-auto" onClick={nextRate} aria-label={`Speed ${rate}. Change`}>
          {rate}×
        </Button>
        {replyTo && (
          <span className="ml-auto max-lg:hidden">
            <ReplyAtButton target={replyTo} track={track} />
          </span>
        )}
      </div>
      {failed && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-destructive">
          The audio didn’t load. Check your connection and press Listen again.
        </p>
      )}
      {ended && replyTo && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-(--r-media) bg-tile px-4 py-3.5">
          <p className="font-serif text-[19px] leading-snug">That was the episode. Anything you want to say to {replyTo.name}?</p>
          <ReplyAtButton target={replyTo} track={track} plain />
        </div>
      )}
      {url && <CopyMoment url={url} time={time} />}
    </section>
  );
}

/** A link that opens the episode at this moment. */
function CopyMoment({ url, time }: { url: string; time: number }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard?.writeText(time >= 5 ? `${url}?t=${time}` : url).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          },
          () => {},
        )
      }
      className="mt-3.5 -ml-1 flex h-8 items-center gap-1.5 rounded-lg px-1 text-[13.5px] text-muted-foreground tabular-nums hover:text-foreground"
    >
      {copied ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
      {copied ? "Link copied" : time >= 5 ? `Copy link from ${formatTime(time)}` : "Copy link"}
    </button>
  );
}
