"use client";

import { ListenButton } from "@/components/listen-button";
import type { Track } from "@/lib/player";

/** Audio in an ordinary post: what it is, when its writer said so, and Listen. */
export function AudioAttachment({ track }: { track: Track }) {
  return (
    <div className="mt-3 flex items-center gap-3.5 rounded-(--r-media) border bg-card py-3 pr-4 pl-3">
      <ListenButton track={track} />
      <span className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-snug text-ink-2">{track.title}</span>
    </div>
  );
}
