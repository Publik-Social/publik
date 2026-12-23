"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Play, Volume2, VolumeX, X } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";

export type Reel = {
  id: string;
  src: string;
  poster: string | null;
  alt: string | null;
  caption: string | null;
  /** "2 d", already formatted by the server */
  time: string | null;
  /** where the post lives: its page here, or the original on its own server */
  link: { href: string; label: string; external?: boolean } | null;
  /** a quiet word beside the time, e.g. "Followers only" */
  note?: string | null;
};

/**
 * One person's reels, full screen: scroll (or ↑ ↓) for the next one, tap to
 * pause. It ends after their last reel; nobody else's come after it. On a
 * phone the clip fills the screen with the words over it; on a computer it
 * stands on the page's own paper with the words beside it. Never cropped.
 * Only the reel on screen and its neighbours are loaded.
 */
export function ReelPlayer({
  reels,
  start,
  author,
  more = false,
  onNearEnd,
  actions,
  ending = "That’s everything.",
  onClose,
}: {
  reels: Reel[];
  start: number;
  author: { name: string; handle?: string | null; avatar?: string | null };
  /** older reels are still to come: no ending yet */
  more?: boolean;
  onNearEnd?: () => void;
  /** like and repost, for someone else's reels */
  actions?: (reel: Reel) => ReactNode;
  /** what it says after the last one */
  ending?: string;
  onClose: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const clips = useRef(new Map<number, HTMLVideoElement>());
  const [at, setAt] = useState(start);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);

  // the browser's Back closes the player instead of leaving the page
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (location.hash !== "#reel") history.pushState(history.state, "", "#reel");
    const onPop = () => close.current();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const leave = useCallback(() => history.back(), []);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const el = scroller.current;
    if (el) {
      el.scrollTop = start * el.clientHeight;
      el.focus({ preventScroll: true });
    }
    return () => {
      document.body.style.overflow = before;
    };
  }, [start]);

  // play the one on screen; a browser that won't start with sound starts without
  useEffect(() => {
    for (const [i, clip] of clips.current) if (i !== at) clip.pause();
    const clip = clips.current.get(at);
    if (!clip) return;
    clip.currentTime = 0;
    clip.play().catch((error: unknown) => {
      if (!(error instanceof DOMException) || error.name !== "NotAllowedError") return;
      setMuted(true);
      clip.muted = true;
      clip.play().catch(() => setPaused(true));
    });
  }, [at]);

  useEffect(() => {
    if (more && at >= reels.length - 3) onNearEnd?.();
  }, [at, more, reels.length, onNearEnd]);

  const go = useCallback((d: number) => {
    const el = scroller.current;
    el?.scrollTo({ top: (Math.round(el.scrollTop / el.clientHeight) + d) * el.clientHeight, behavior: "smooth" });
  }, []);
  const toggle = useCallback(() => {
    const clip = clips.current.get(at);
    if (!clip) return;
    if (clip.paused) void clip.play().catch(() => {});
    else clip.pause();
  }, [at]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave();
      else if (e.key === "ArrowDown") go(1);
      else if (e.key === "ArrowUp") go(-1);
      // on a button or link, Space presses that
      else if (e.key === " " && !(e.target as HTMLElement).closest("button, a")) toggle();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, leave, toggle]);

  const round =
    "flex size-11 items-center justify-center rounded-full bg-black/45 text-white transition hover:bg-black/60 lg:bg-muted lg:text-foreground lg:hover:bg-tile";

  const words = (reel: Reel, over: boolean) => (
    <>
      <div className="flex items-center gap-3">
        <ActorAvatar src={author.avatar} name={author.name} handle={author.handle} size={36} />
        <p className="min-w-0 leading-[1.3]">
          <span className="block truncate text-[14.5px] font-semibold">{author.name}</span>
          <span className={`block truncate text-[13.5px] ${over ? "text-white/80" : "text-muted-foreground"}`}>
            {[reel.time, reel.note].filter(Boolean).join(" · ")}
          </span>
        </p>
      </div>
      {reel.caption && (
        <p className={`mt-3 font-serif text-[17px] leading-[1.45] whitespace-pre-line break-words ${over ? "max-h-[30vh] overflow-y-auto" : "max-h-[50vh] overflow-y-auto text-ink-2"}`}>
          {reel.caption}
        </p>
      )}
      <div className={`mt-3 flex items-center gap-2 ${over ? "[&_button]:text-white" : ""}`}>
        {reel.link && (
          <a
            href={reel.link.href}
            {...(reel.link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="inline-flex min-h-8 items-center gap-1 text-[14px] font-medium underline decoration-current/40 underline-offset-[3px] hover:decoration-current"
          >
            {reel.link.label}
            {reel.link.external && <ArrowUpRight className="size-3.5" />}
          </a>
        )}
        {actions?.(reel)}
      </div>
    </>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label={`Reels by ${author.name}`} className="fixed inset-0 z-50 bg-black animate-in fade-in duration-150 lg:bg-background">
      <div
        ref={scroller}
        tabIndex={-1}
        onScroll={(e) => {
          const el = e.currentTarget;
          const now = Math.round(el.scrollTop / el.clientHeight);
          if (now !== at) setAt(now);
        }}
        className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none"
      >
        {reels.map((reel, i) => (
          <section key={reel.id} aria-label={`Reel ${i + 1}`} className="flex h-full snap-start snap-always items-center justify-center lg:gap-10">
            <div className="relative h-full w-full overflow-hidden bg-black sm:aspect-[9/16] sm:w-auto lg:h-[min(92%,900px)] lg:rounded-(--r-media)">
              {Math.abs(i - at) <= 1 && (
                <Clip
                  reel={reel}
                  current={i === at}
                  muted={muted}
                  keep={(el) => {
                    if (el) clips.current.set(i, el);
                    else clips.current.delete(i);
                  }}
                  onPaused={(p) => i === at && setPaused(p)}
                  onTap={toggle}
                />
              )}
              {i === at && paused && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex size-16 items-center justify-center rounded-full bg-black/55 text-white">
                    <Play className="ml-1 size-7 fill-current" />
                  </span>
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-5 pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white pointer-events-none lg:hidden">
                <div className="pointer-events-auto">{words(reel, true)}</div>
              </div>
            </div>
            <aside className="w-[320px] shrink-0 max-lg:hidden">{words(reel, false)}</aside>
          </section>
        ))}
        <section className="flex h-full snap-start flex-col items-center justify-center gap-5 bg-background px-6 text-center">
          <p className="font-serif text-[27px] text-ink-2 italic">{more ? "Getting older reels…" : ending}</p>
          {!more && (
            <button type="button" onClick={leave} className="rounded-lg bg-muted px-4 py-2.5 text-[14.5px] font-medium hover:bg-tile">
              Back to the page
            </button>
          )}
        </section>
      </div>

      <div className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 flex gap-2">
        {at < reels.length && (
          <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? "Turn sound on" : "Turn sound off"} className={round}>
            {muted ? <VolumeX className="size-5" strokeWidth={1.6} /> : <Volume2 className="size-5" strokeWidth={1.6} />}
          </button>
        )}
        <button type="button" onClick={leave} aria-label="Close" className={round}>
          <X className="size-[22px]" strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}

/** One clip, with a thin line that shows how far it has come. */
function Clip({
  reel,
  current,
  muted,
  keep,
  onPaused,
  onTap,
}: {
  reel: Reel;
  current: boolean;
  muted: boolean;
  keep: (el: HTMLVideoElement | null) => void;
  onPaused: (paused: boolean) => void;
  onTap: () => void;
}) {
  const line = useRef<HTMLSpanElement>(null);
  return (
    <>
      <video
        ref={keep}
        src={reel.src}
        poster={reel.poster ?? undefined}
        preload={current ? "auto" : "metadata"}
        muted={muted}
        loop
        playsInline
        aria-label={reel.alt ?? "Reel"}
        onClick={onTap}
        onPlay={() => onPaused(false)}
        onPause={() => onPaused(true)}
        onTimeUpdate={(e) => {
          const { currentTime, duration } = e.currentTarget;
          if (line.current && duration) line.current.style.width = `${(currentTime / duration) * 100}%`;
        }}
        className="size-full object-contain"
      />
      <span aria-hidden className="absolute inset-x-0 bottom-0 z-10 h-[3px] bg-white/30">
        <span ref={line} className="block h-full bg-white" />
      </span>
    </>
  );
}
