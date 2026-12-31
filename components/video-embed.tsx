"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import type { VideoLink } from "@/lib/video-links";

type Info = { title: string | null; author: string | null; thumb: boolean };

/**
 * A YouTube, Vimeo or PeerTube link in a post, shown as the video: its
 * thumbnail, title and channel (fetched through our server), and a play
 * button. The video site's player only loads once the reader presses
 * play, so nobody is tracked for scrolling past. Presses stay inside
 * it, so they don't also open the post around it.
 */
export function VideoEmbed({ video, className = "" }: { video: VideoLink; className?: string }) {
  const [playing, setPlaying] = useState(false);
  const [info, setInfo] = useState<Info | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const api = `/api/video?u=${encodeURIComponent(video.url)}`;

  useEffect(() => {
    let live = true;
    fetch(api)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Info | null) => live && setInfo(d ?? { title: null, author: null, thumb: false }))
      .catch(() => live && setInfo({ title: null, author: null, thumb: false }));
    return () => {
      live = false;
    };
  }, [api]);

  const frame = video.tall ? "aspect-[9/16] w-full max-w-[300px]" : "aspect-video w-full";
  const label = info?.title ?? `Video on ${video.site}`;

  return (
    <figure className={`min-w-0 ${className}`} onClick={(e) => e.stopPropagation()}>
      <div className={`relative overflow-hidden rounded-(--r-media) bg-muted ${frame}`}>
        {playing ? (
          <iframe
            src={video.embed}
            title={label}
            className="absolute inset-0 size-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`Play ${label}. Loads the player from ${video.site}.`}
            title={`Play — loads from ${video.site}`}
            className="group absolute inset-0 size-full cursor-pointer"
          >
            {info?.thumb && !thumbFailed && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={`${api}&img=1`}
                alt=""
                loading="lazy"
                onError={() => setThumbFailed(true)}
                className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            )}
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors group-hover:bg-black/70">
                <Play className="ml-0.5 size-5 fill-current" />
              </span>
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 flex min-w-0 flex-col gap-0.5 text-[13.5px] leading-snug">
        {info?.title && (
          <a
            href={video.url}
            target="_blank"
            rel="nofollow noopener noreferrer"
            className="line-clamp-2 font-semibold text-foreground hover:underline"
          >
            {info.title}
          </a>
        )}
        <span className="truncate text-muted-foreground">
          {info?.author ? `${info.author} · ${video.site}` : video.site}
        </span>
      </figcaption>
    </figure>
  );
}
