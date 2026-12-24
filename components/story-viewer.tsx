"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Maximize2, Pause, Play, Trash2, X } from "lucide-react";
import { LikeMark } from "@/components/icons";
import { deleteStoryAction, toggleLikeAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { relative } from "@/lib/relative";
import { StoryCanvas } from "@/components/story-canvas";
import { mediaStyle } from "@/lib/story-style";
import { hasTone, secondFrame, storyColours, type StoryStyle } from "@/lib/story-style";

export type StoryItem = {
  id: string;
  body: string;
  published_at: string;
  expires_at: string | null;
  media: { path: string; media_type: string; alt_text: string | null }[];
  /** how it looks (stories made since 2026-12-20); older ones keep the plain player */
  style?: StoryStyle | null;
  /** she has loved it (someone else's story); undefined = no heart (her own) */
  liked?: boolean;
};

const IMAGE_MS = 5000;
/** text-only stories stay up long enough to read */
const textMs = (body: string) => Math.min(12_000, Math.max(IMAGE_MS, body.length * 45));

/**
 * Full-screen story player: all live stories in order, with segmented
 * progress. Images/text advance on a timer, videos when they end. Tap the
 * left third for back and the rest for next. Hold to pause, ←/→ and Space
 * work too, Esc closes. It closes itself after the last story. Back on
 * the first story goes to the previous person when `onStart` is given.
 * Someone else's story has a heart: loving it sends a Like to its author.
 * Her own (`deletable`) has a bin: Delete / Keep, and Delete removes it
 * here and on her followers' servers, then plays on with the next one.
 */
export function StoryViewer({
  stories,
  startAt,
  name,
  handle,
  avatarSrc,
  now,
  onSeen,
  onClose,
  onEnd,
  onStart,
  openLink = true,
  deletable = false,
}: {
  stories: StoryItem[];
  startAt: number;
  name: string;
  handle: string;
  avatarSrc?: string | null;
  now: number;
  onSeen: (story: StoryItem) => void;
  onClose: () => void;
  /** after the last story (e.g. on to the next person); defaults to closing */
  onEnd?: () => void;
  /** back from the first story (e.g. to the previous person); defaults to staying put */
  onStart?: () => void;
  /** link to the story's page (her own stories only) */
  openLink?: boolean;
  /** her own stories: a Delete button in the header */
  deletable?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [index, setIndex] = useState(startAt);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const holdStart = useRef(0);
  const router = useRouter();
  // stories she deleted in this sitting, gone from the player at once
  const [gone, setGone] = useState<string[]>([]);
  const list = useMemo(() => stories.filter((s) => !gone.includes(s.id)), [stories, gone]);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const story = list[index];
  const clip = story?.media.find((m) => m.media_type === "video");
  const still = story?.media.find((m) => m.media_type !== "video");
  const style = story?.style ?? null;
  const drawn = Boolean(style?.pen?.length);
  const pair = style?.look === "two" ? story?.media.filter((m) => m.media_type !== "video")[1] : undefined;
  // a text story on a light tone: the header and progress in its ink, no dark gradient
  const textTone = style && hasTone(style.look) ? storyColours(style) : null;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) {
      d.showModal();
      // showModal focuses the first button (the bin, or Pause), which then
      // wears a focus ring before anyone has touched anything: hold focus on
      // the player itself, where the arrow keys and Space already work
      d.focus();
    }
  }, []);

  const next = useCallback(() => {
    setProgress(0);
    if (index + 1 < list.length) setIndex(index + 1);
    else (onEnd ?? onClose)();
  }, [index, list.length, onClose, onEnd]);
  const prev = useCallback(() => {
    setProgress(0);
    if (index > 0) setIndex(index - 1);
    else onStart?.();
  }, [index, onStart]);

  // loves, by story id: optimistic, reverted if the Like couldn't be sent
  const [loved, setLoved] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const isLoved = story ? (loved[story.id] ?? story.liked ?? false) : false;
  const toggleLove = useCallback(() => {
    if (!story || story.liked === undefined) return;
    const id = story.id;
    const next = !(loved[id] ?? story.liked);
    setLoved((l) => ({ ...l, [id]: next }));
    setFailed(null);
    toggleLikeAction(id, next)
      .catch(() => ({ liked: !next, ok: false }))
      .then((r) => {
        setLoved((l) => ({ ...l, [id]: r.liked }));
        if (!r.ok) setFailed(id);
      });
  }, [story, loved]);

  const askDelete = useCallback(() => {
    setPaused(true);
    setDeleteFailed(false);
    setConfirming(true);
  }, []);
  const keep = useCallback(() => {
    setConfirming(false);
    setPaused(false);
  }, []);
  const confirmDelete = useCallback(() => {
    if (!story || deleting) return;
    const id = story.id;
    setDeleting(true);
    deleteStoryAction(id)
      .catch(() => ({ ok: false }))
      .then((r) => {
        setDeleting(false);
        if (!r.ok) return setDeleteFailed(true);
        setConfirming(false);
        setProgress(0);
        setPaused(false);
        router.refresh();
        const left = list.length - 1;
        if (left === 0) return onClose();
        // the one after it slides into its place; after the last, step back one
        if (index >= left) setIndex(left - 1);
        setGone((g) => [...g, id]);
      });
  }, [story, deleting, list.length, index, onClose, router]);

  // mark each story seen as it is shown
  useEffect(() => {
    if (story) onSeen(story);
  }, [story, onSeen]);

  // timer for images / text (videos report their own progress)
  useEffect(() => {
    if (!story || clip || paused) return;
    const duration = still ? IMAGE_MS : textMs(story.body);
    let start = performance.now() - progress * duration;
    let raf = 0;
    const tick = (t: number) => {
      const p = (t - start) / duration;
      if (p >= 1) return next();
      setProgress(p);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      start = 0;
    };
    // progress is read once to resume after a pause
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, clip, still, paused, next]);

  // video: play/pause with the viewer, sound on (opened by a click, so allowed)
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (paused) v.pause();
    else v.play().catch(() => {
      v.muted = true; // autoplay policy fallback
      v.play().catch(() => {});
    });
  }, [paused, index]);

  // preload the next still
  useEffect(() => {
    const n = list[index + 1]?.media.find((m) => m.media_type !== "video");
    if (n) new Image().src = n.path;
  }, [index, list]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // the Delete / Keep question has the keyboard while it is up
      if (confirming) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, confirming]);

  if (!story) return null;
  const left = story.expires_at ? Math.max(0, new Date(story.expires_at).getTime() - now) : null;
  const leftLabel = left === null ? null : left >= 3_600_000 ? `${Math.floor(left / 3_600_000)}h left` : `${Math.max(1, Math.round(left / 60_000))}m left`;

  return (
    <dialog
      ref={dialog}
      aria-label="Stories"
      tabIndex={-1}
      onClose={onClose}
      onCancel={(e) => {
        // Esc answers Keep first, and closes the player only after that
        if (confirming) {
          e.preventDefault();
          keep();
        }
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white outline-none backdrop:bg-black"
    >
      <div className="relative mx-auto flex h-full w-full max-w-[min(100vw,calc(100dvh*9/16))] flex-col">
        {/* progress segments */}
        <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-3 pt-3" style={textTone ? { color: textTone.ink } : undefined}>
          {list.map((s, i) => (
            <span key={s.id} className="relative h-[3px] flex-1 overflow-hidden rounded-full">
              <span className="absolute inset-0 bg-current opacity-30" />
              <span
                className="relative block h-full rounded-full bg-current"
                style={{ width: `${i < index ? 100 : i === index ? Math.min(100, progress * 100) : 0}%` }}
              />
            </span>
          ))}
        </div>

        {/* header */}
        <div
          className={`absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 px-3 pt-7 pb-6 ${textTone ? "" : "bg-gradient-to-b from-black/60 to-transparent"}`}
          style={textTone ? { color: textTone.ink } : undefined}
        >
          <ActorAvatar src={avatarSrc} name={name} handle={handle} size={32} />
          <span className="min-w-0 truncate text-[14.5px] font-semibold">{name}</span>
          <span className="shrink-0 whitespace-nowrap text-[13.5px] opacity-70">{relative(story.published_at, now)}</span>
          {leftLabel && <span className="shrink-0 whitespace-nowrap text-[13px] opacity-60 max-[380px]:hidden">· {leftLabel}</span>}
          {confirming ? (
            <span role="group" aria-label="Delete this story everywhere?" className="ml-auto flex shrink-0 items-center gap-1.5">
              {deleteFailed && <span className="mr-1 text-[12.5px] opacity-80">Not deleted</span>}
              {/* own pills, not the app's buttons: they sit on a photo, night or paper alike */}
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                title="Deletes it here and on your followers' servers"
                className="h-8 rounded-full bg-white px-3.5 text-[13.5px] font-medium text-[#c0262d] ring-1 ring-black/10 transition-opacity hover:bg-white/90 disabled:opacity-60"
              >
                Delete
              </button>
              <button
                type="button"
                autoFocus
                onClick={keep}
                className="h-8 rounded-full bg-black/40 px-3.5 text-[13.5px] font-medium text-white backdrop-blur-sm hover:bg-black/55"
              >
                Keep
              </button>
            </span>
          ) : (
          <span className="ml-auto flex shrink-0 items-center gap-1">
            {deletable && (
              <button
                type="button"
                aria-label="Delete story"
                title="Delete story"
                onClick={askDelete}
                className="flex size-9 items-center justify-center rounded-full hover:bg-current/15"
              >
                <Trash2 className="size-4" />
              </button>
            )}
            <button
              type="button"
              aria-label={paused ? "Play" : "Pause"}
              onClick={() => setPaused((p) => !p)}
              className="flex size-9 items-center justify-center rounded-full hover:bg-current/15"
            >
              {paused ? <Play className="size-4 fill-current" /> : <Pause className="size-4 fill-current" />}
            </button>
            {openLink && <Link
              href={`/posts/${story.id}`}
              aria-label="Open story page"
              title="Open story page"
              className="flex size-9 items-center justify-center rounded-full hover:bg-white/15"
            >
              <Maximize2 className="size-4" />
            </Link>}
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="flex size-9 items-center justify-center rounded-full hover:bg-white/15"
            >
              <X className="size-5" />
            </button>
          </span>
          )}
        </div>

        {/* the story */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden" style={drawn && textTone ? { background: textTone.bg } : undefined}>
          {style ? (
            // a drawing belongs to a spot on the page, so a drawn story keeps its shape on any screen
            <div className={drawn ? "aspect-[9/16] w-full overflow-hidden" : "size-full"}>
            <StoryCanvas
              key={story.id}
              style={style}
              body={story.body}
              media2={
                pair ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={pair.path} alt={pair.alt_text ?? ""} className="size-full" style={mediaStyle(secondFrame(style))} />
                ) : null
              }
              cornerButton={story.liked !== undefined}
              media={
                clip ? (
                  <video
                    ref={video}
                    src={clip.path}
                    poster={still?.path}
                    playsInline
                    autoPlay
                    className="size-full"
                    style={mediaStyle(style)}
                    onTimeUpdate={(e) => {
                      const v = e.currentTarget;
                      if (v.duration) setProgress(v.currentTime / v.duration);
                    }}
                    onEnded={next}
                  />
                ) : still ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={still.path} alt={still.alt_text ?? ""} className="size-full" style={mediaStyle(style)} />
                ) : null
              }
            />
            </div>
          ) : clip ? (
            <video
              key={story.id}
              ref={video}
              src={clip.path}
              poster={still?.path}
              playsInline
              autoPlay
              className="h-full w-full object-contain"
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration) setProgress(v.currentTime / v.duration);
              }}
              onEnded={next}
            />
          ) : still ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img key={story.id} src={still.path} alt={still.alt_text ?? ""} className="h-full w-full object-contain" />
          ) : (
            <div className="story-text-bg flex h-full w-full items-center justify-center p-8">
              <p className="whitespace-pre-line text-center text-2xl font-semibold leading-snug">{story.body}</p>
            </div>
          )}

          {/* tap zones: back (left third) / next; hold anywhere to pause */}
          <div
            className="absolute inset-0 z-10 flex"
            onPointerDown={() => {
              if (confirming) return;
              holdStart.current = performance.now();
              setPaused(true);
            }}
            onPointerLeave={() => holdStart.current && setPaused(false)}
          >
            {[prev, next].map((go, i) => (
              <button
                key={i}
                type="button"
                aria-label={i === 0 ? "Previous story" : "Next story"}
                className={i === 0 ? "h-full w-1/3 cursor-w-resize" : "h-full flex-1 cursor-e-resize"}
                onPointerUp={() => {
                  // a tap answers Keep while Delete / Keep is up
                  if (confirming) return keep();
                  const held = performance.now() - holdStart.current;
                  holdStart.current = 0;
                  setPaused(false);
                  if (held < 250) go();
                }}
              />
            ))}
          </div>
        </div>

        {story.liked !== undefined && (
          <div className="absolute right-3 bottom-4 z-30 flex items-center gap-2">
            {failed === story.id && <span className="rounded-full bg-black/60 px-2.5 py-1 text-[12.5px]">Not sent</span>}
            <button
              type="button"
              aria-pressed={isLoved}
              aria-label={isLoved ? "Unlove story" : "Love story"}
              title={isLoved ? "Unlove" : "Love"}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={toggleLove}
              className="flex size-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition-transform active:scale-90"
            >
              <LikeMark
                className={`size-6 transition-transform ${isLoved ? "scale-110 text-[#ff5a6e]" : ""}`}
                strokeWidth={1.6}
                fill={isLoved ? "currentColor" : "none"}
              />
            </button>
          </div>
        )}

        {!style && (clip || still) && story.body && (
          <p className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/70 to-transparent px-5 pt-10 pb-6 text-center text-[15px] leading-snug">
            {story.body}
          </p>
        )}
      </div>
    </dialog>
  );
}
