"use client";

import Link from "next/link";
import { Pause, Play, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { dismiss, toggle, usePlayer } from "@/lib/player";
import { formatLength } from "@/lib/time-code";

/** The episode the pill should show, if any: not on its own page, where the page is the player. */
export function usePillTrack() {
  return usePlayer((s) => (s.track && s.page !== s.track.key ? s.track : null));
}

/** Play or pause, the title, and how much is left. */
export function NowPlaying() {
  const track = usePillTrack();
  const playing = usePlayer((s) => s.playing);
  const status = usePlayer((s) => {
    if (s.failed) return "Couldn’t play it. Try again.";
    if (s.ended) return "Finished";
    const left = s.duration ? formatLength(s.duration - s.time) : null;
    return left ? `${s.playing ? "" : "Paused, "}${left} left` : s.playing ? "Playing" : "Paused";
  });
  const ended = usePlayer((s) => s.ended);
  if (!track) return null;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <button
        type="button"
        onClick={() => toggle(track)}
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
        className={buttonVariants({ size: "icon", className: "size-10" })}
      >
        {playing ? <Pause className="size-4 fill-current" strokeWidth={0} /> : <Play className="size-4 fill-current" strokeWidth={0} />}
      </button>
      <Link href={track.href} className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-serif text-[16px]">{track.title}</span>
        <span className="block truncate text-[12.5px] text-muted-foreground tabular-nums">{status}</span>
      </Link>
      {ended ? (
        <Link href={`${track.href}#replies`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
          Reply
        </Link>
      ) : null}
      {!playing && (
        <button
          type="button"
          onClick={dismiss}
          aria-label="Take it away"
          title="Take it away"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      )}
    </span>
  );
}

/** The same pill where the phone navigation isn't: on wide screens, and for visitors. */
export function PlayerPill() {
  if (!usePillTrack()) return null;
  return (
    <aside aria-label="Now playing" className="player-pill fixed inset-x-0 z-40 flex justify-center px-4">
      <div className="pill flex h-[56px] w-full max-w-[420px] items-center rounded-[21px] px-2">
        <NowPlaying />
      </div>
    </aside>
  );
}
