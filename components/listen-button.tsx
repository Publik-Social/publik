"use client";

import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { play, toggle, usePlayer, type Track } from "@/lib/player";
import { formatLength, formatTime } from "@/lib/time-code";

/** Listen, Pause, or "Continue, 11 min left" once she has started it. */
export function ListenButton({
  track,
  size = "default",
  variant = "default",
  label = "Listen",
  compact = false,
}: {
  track: Track;
  size?: "default" | "lg";
  variant?: "default" | "secondary";
  label?: string;
  /** in a narrow row: "Continue" without the time left */
  compact?: boolean;
}) {
  const playing = usePlayer((s) => s.playing && s.track?.key === track.key);
  // whole minutes, so it doesn't redraw with every tick
  const left = usePlayer((s) => {
    const place = s.track?.key === track.key ? (s.ended ? 0 : s.time) : (s.places[track.key] ?? 0);
    return place >= 5 && track.seconds ? Math.max(1, Math.round((track.seconds - place) / 60)) : 0;
  });
  return (
    <Button type="button" size={size} variant={variant} className="shrink-0" onClick={() => toggle(track)}>
      {playing ? <Pause className="size-3.5 fill-current" strokeWidth={0} /> : <Play className="size-3.5 fill-current" strokeWidth={0} />}
      {playing ? "Pause" : left ? (compact ? "Continue" : `Continue, ${formatLength(left * 60)} left`) : label}
    </Button>
  );
}

/** "Hear this line", "Play from 4:12" */
export function PlayFrom({ track, at, children, variant = "secondary" }: { track: Track; at: number; children: React.ReactNode; variant?: "default" | "secondary" }) {
  return (
    <Button type="button" variant={variant} onClick={() => play(track, at)}>
      {children}
    </Button>
  );
}

/** A moment in the episode, as a small button: "12:40". */
export function MomentButton({ track, at, label }: { track: Track; at: number; label?: string }) {
  const time = label ?? formatTime(at);
  return (
    <button
      type="button"
      onClick={() => play(track, at)}
      aria-label={`Play from ${time}`}
      className="mr-1.5 inline-flex h-[26px] items-center gap-1 rounded-[9px] bg-tile px-2 align-[1px] font-mono text-[13px] font-medium text-highlight tabular-nums transition hover:brightness-95"
    >
      <Play className="size-2.5 fill-current" strokeWidth={0} aria-hidden />
      {time}
    </button>
  );
}
