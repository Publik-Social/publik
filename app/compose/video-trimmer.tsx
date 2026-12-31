"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { clipLength, longestTrim, paintStrip, trimVideo, TrimError, type Range } from "@/lib/trim-video";

/**
 * Choose which part of a video to post: a strip of its frames with a handle
 * at each end, and the video itself above, playing just that part. Dragging
 * between the handles moves the whole part along.
 */

const FRAMES = 9;
const SHORTEST = 1;
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

const clock = (seconds: number) => {
  const tenths = Math.round(seconds * 10);
  const s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${tenths % 10}`;
};
const length = (seconds: number) => {
  const s = Math.round(seconds);
  if (s < 60) return `${s} sec`;
  return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${Math.floor(s / 60)} min`;
};

const once = (el: HTMLElement, event: string) => new Promise((r) => el.addEventListener(event, r, { once: true }));

type Grip = "start" | "end" | "middle";

export function VideoTrimmer({
  file,
  initial,
  tooBig,
  longer = " For a longer video, paste its YouTube or PeerTube link in the post.",
  onDone,
  onClose,
}: {
  file: File;
  /** the part she chose last time */
  initial?: Range | null;
  /** the whole file can't go up as it is */
  tooBig: boolean;
  /** what she can do with a video longer than the longest part */
  longer?: string;
  /** the part, cut; the same file when she kept all of it */
  onDone: (clip: File, range: Range | null) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const frames = useRef<HTMLCanvasElement>(null);
  const grab = useRef<{ grip: Grip; x: number; range: Range } | null>(null);
  const work = useRef<AbortController | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [longest, setLongest] = useState(0);
  const [range, setRange] = useState<Range>({ start: 0, end: 0 });
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;
  const ready = longest > 0;
  const begun = useRef(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSrc(url);
    return () => {
      URL.revokeObjectURL(url);
      work.current?.abort();
    };
  }, [file]);

  const seek = (to: number) => {
    if (video.current) video.current.currentTime = to;
    setAt(to);
  };

  const begin = async (total: number) => {
    if (begun.current || !Number.isFinite(total) || total <= 0) return;
    begun.current = true;
    const most = await longestTrim(file, total).catch(() => total);
    const first = initial ?? { start: 0, end: Math.min(total, most) };
    setDuration(total);
    setLongest(most);
    setRange(first);
    seek(first.start);
  };

  // an iPhone saving power doesn't load a video until it's played: read the length from the file instead
  useEffect(() => {
    const wait = setTimeout(() => {
      if (!begun.current && !video.current?.error) void clipLength(file).then(begin, () => setError("This browser can't read how long that video is."));
    }, 1200);
    return () => clearTimeout(wait);
    // once, for this file
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  // the strip: a few frames from the whole video, painted as they come
  useEffect(() => {
    if (!src || !duration) return;
    let gone = false;
    let reel: HTMLVideoElement | null = null;
    /** the slower way, for browsers that can't read frames from the file */
    const play = async () => {
      reel = document.createElement("video");
      reel.muted = true;
      reel.playsInline = true;
      reel.preload = "auto";
      reel.src = src;
      const canvas = frames.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      await once(reel, "loadeddata");
      const w = canvas.width / FRAMES;
      for (let i = 0; i < FRAMES && !gone; i++) {
        const seeked = once(reel, "seeked");
        reel.currentTime = ((i + 0.5) / FRAMES) * duration;
        await seeked;
        const scale = Math.max(w / reel.videoWidth, canvas.height / reel.videoHeight);
        const [sw, sh] = [w / scale, canvas.height / scale];
        ctx.drawImage(reel, (reel.videoWidth - sw) / 2, (reel.videoHeight - sh) / 2, sw, sh, i * w, 0, w, canvas.height);
      }
    };
    void (async () => {
      if (!frames.current) return;
      const painted = await paintStrip(file, frames.current, FRAMES, duration, () => gone);
      if (!painted && !gone) await play();
    })();
    return () => {
      gone = true;
      reel?.removeAttribute("src");
      reel?.load();
    };
  }, [file, src, duration]);

  // while it plays: move the line, and go round within the part
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const v = video.current;
      if (v) {
        if (v.currentTime >= range.end || v.currentTime < range.start - 0.3) v.currentTime = range.start;
        setAt(v.currentTime);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, range]);

  const togglePlay = () => {
    const v = video.current;
    if (!v || !ready || busy) return;
    if (!v.paused) return v.pause();
    if (v.currentTime >= range.end - 0.05 || v.currentTime < range.start) v.currentTime = range.start;
    void v.play().catch(() => {});
  };

  /** Move one end (or the whole part) by some seconds, from where it was. A handle that reaches the longest part takes the other end along. */
  const move = (grip: Grip, from: Range, by: number) => {
    video.current?.pause();
    const least = Math.min(SHORTEST, duration);
    let { start, end } = from;
    if (grip === "start") {
      start = clamp(start + by, 0, end - least);
      end = Math.min(end, start + longest);
    } else if (grip === "end") {
      end = clamp(end + by, start + least, duration);
      start = Math.max(start, end - longest);
    } else {
      const size = end - start;
      start = clamp(start + by, 0, duration - size);
      end = start + size;
    }
    setRange({ start, end });
    setError(null);
    seek(grip === "end" ? Math.max(start, end - 0.05) : start);
  };

  const take = (grip: Grip, e: React.PointerEvent) => {
    if (!ready || busy) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { grip, x: e.clientX, range };
  };
  const drag = (e: React.PointerEvent) => {
    const g = grab.current;
    const width = strip.current?.clientWidth;
    if (g && width) move(g.grip, g.range, ((e.clientX - g.x) / width) * duration);
  };
  const drop = () => {
    grab.current = null;
  };

  const handle = (grip: "start" | "end", label: string) => (
    <div
      onPointerDown={(e) => take(grip, e)}
      onPointerMove={drag}
      onPointerUp={drop}
      onPointerCancel={drop}
      role="slider"
      tabIndex={ready && !busy ? 0 : -1}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration * 10) / 10}
      aria-valuenow={Math.round(range[grip] * 10) / 10}
      aria-valuetext={clock(range[grip])}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -5, PageUp: 5 }[e.key];
        if (!step || busy) return;
        e.preventDefault();
        move(grip, range, e.shiftKey ? step * 10 : step);
      }}
      // wider than it looks, so a thumb finds it
      className={`absolute inset-y-0 flex w-4 cursor-ew-resize touch-none items-center justify-center bg-highlight outline-none before:absolute before:-inset-y-2 before:w-10 focus-visible:ring-3 focus-visible:ring-ring/50 ${
        grip === "start" ? "left-0 -translate-x-full rounded-l-lg before:right-0" : "right-0 translate-x-full rounded-r-lg before:left-0"
      }`}
    >
      <span className="h-5 w-[3px] rounded-full bg-highlight-foreground/90" />
    </div>
  );

  const cancel = useCallback(() => {
    if (work.current) work.current.abort();
    else onClose();
  }, [onClose]);

  const whole = range.start < 0.05 && range.end > duration - 0.05;

  const done = async () => {
    video.current?.pause();
    if (whole && !tooBig) return onDone(file, null);
    const job = new AbortController();
    work.current = job;
    setError(null);
    setProgress(0);
    try {
      const clip = await trimVideo(file, range, { duration, onProgress: setProgress, signal: job.signal });
      work.current = null;
      onDone(clip, range);
    } catch (e) {
      work.current = null;
      setProgress(null);
      if (job.signal.aborted) return;
      console.warn("[trim]", e);
      setError(e instanceof TrimError ? e.message : "The video couldn't be cut. Try a shorter part.");
    }
  };

  const pct = (seconds: number) => `${duration ? (seconds / duration) * 100 : 0}%`;

  return (
    <Sheet onClose={cancel} label="Choose the part to post">
      <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-(--r-media) bg-muted">
        {src && (
          <video
            ref={video}
            src={src}
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => void begin(e.currentTarget.duration)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              // the part runs to the very end: go round
              seek(range.start);
              void video.current?.play().catch(() => {});
            }}
            onError={() => setError("This browser can't play that video, so it can't be cut here. Try it on your phone, or in Safari.")}
            onClick={togglePlay}
            className="block max-h-[42dvh] min-h-[120px] max-w-full"
          />
        )}
        {ready && !playing && !busy && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play the part"
            className="absolute top-1/2 left-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-foreground/60 text-background hover:bg-foreground/75"
          >
            <Play className="ml-0.5 size-6 fill-current" />
          </button>
        )}
      </div>

      {/* the handles stand outside the part, so the strip leaves them room */}
      <div className="mt-4 px-4 select-none">
        <div ref={strip} className="relative h-13">
          <canvas ref={frames} width={FRAMES * 88} height={104} className="absolute inset-0 size-full rounded-lg bg-muted" aria-hidden />
          {ready && (
            <>
              <div className="absolute inset-y-0 left-0 rounded-l-lg bg-card/75" style={{ width: pct(range.start) }} />
              <div className="absolute inset-y-0 right-0 rounded-r-lg bg-card/75" style={{ left: pct(range.end) }} />
              <div className="absolute inset-y-0" style={{ left: pct(range.start), right: `calc(100% - ${pct(range.end)})` }}>
                <div
                  onPointerDown={(e) => take("middle", e)}
                  onPointerMove={drag}
                  onPointerUp={drop}
                  onPointerCancel={drop}
                  className="absolute inset-0 cursor-grab touch-none border-y-3 border-highlight active:cursor-grabbing"
                />
                {handle("start", "Start")}
                {handle("end", "End")}
              </div>
              <div className="pointer-events-none absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded-full bg-foreground ring-1 ring-card" style={{ left: pct(clamp(at, range.start, range.end)) }} />
            </>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-baseline justify-between px-4 text-[13px] text-muted-foreground tabular-nums">
        <span>{clock(range.start)}</span>
        <span className="text-[14.5px] font-medium text-foreground">{ready ? length(range.end - range.start) : ""}</span>
        <span>{clock(range.end)}</span>
      </div>

      {error ? (
        <p className="mt-3 text-[13.5px] font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : (
        ready &&
        longest < duration - 0.05 && <p className="mt-3 text-[13.5px] text-muted-foreground">Pick up to {length(Math.floor(longest))}.{longer}</p>
      )}

      <div className="mt-5 flex items-center justify-end gap-2">
        {busy && (
          <span className="mr-auto text-[13.5px] text-muted-foreground tabular-nums" role="status">
            Preparing, {Math.round(progress * 100)}%
          </span>
        )}
        <Button type="button" variant="ghost" onClick={cancel}>
          Cancel
        </Button>
        <Button type="button" onClick={() => void done()} disabled={!ready || busy}>
          {whole ? "Use video" : "Use this part"}
        </Button>
      </div>
    </Sheet>
  );
}
