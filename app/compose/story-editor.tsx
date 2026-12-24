"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StoryCanvas } from "@/components/story-canvas";
import { mediaStyle } from "@/lib/story-style";
import { createPostAction } from "@/app/actions";
import { compressImage, uploadImage } from "@/lib/upload-image";
import { makePoster, uploadVideo, VIDEO_LIMIT_MB } from "@/lib/video-poster";
import {
  MEDIA_LOOKS,
  TEXT_LOOKS,
  TONES,
  TONE_ORDER,
  finishListBody,
  isMediaLook,
  type StoryLook,
  type StoryStyle,
  type StoryTone,
} from "@/lib/story-style";

/**
 * The story editor (new-post workshop, 2026-12-20; writing on the story,
 * 2026-12-24). What you see is the story. Every place for words shows a
 * faint prompt until something is written there, and what is left empty
 * isn't in the story that goes out. A look is chosen from small pictures of
 * your own words and photo, and never changes by itself. Stories go to
 * your followers and are gone after 24 hours.
 */

type Tab = "look" | "photo" | "colour";
const LOOKS: { look: StoryLook; label: string }[] = [...TEXT_LOOKS, ...MEDIA_LOOKS];

type StoryMedia = {
  kind: "image" | "video";
  preview: string;
  refs: { id: string; width?: number; height?: number }[];
  busy: boolean;
};

export function StoryEditor({ author }: { author: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState("");
  const [tone, setTone] = useState<StoryTone>("paper");
  const [look, setLook] = useState<StoryLook>("paper");
  const [place, setPlace] = useState("");
  const [time, setTime] = useState("");
  const [tab, setTab] = useState<Tab>("look");
  const stage = useRef<HTMLDivElement>(null);
  /** the button under the text being written: where it sits, and whether it's the last one */
  const [next, setNext] = useState<{ top: number; last: boolean } | null>(null);
  const [focal, setFocal] = useState({ x: 0.5, y: 0.5 });
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; dist: number; focal: { x: number; y: number }; zoom: number; w: number; h: number } | null>(null);
  const [media, setMedia] = useState<StoryMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // a hard load has nowhere to go back to
  const close = () => (window.history.length > 1 ? router.back() : router.push("/"));

  const photoLook = isMediaLook(look);
  const styleFor = (l: StoryLook): StoryStyle => ({
    v: 1,
    look: l,
    ...(isMediaLook(l) ? { focal, zoom } : {}),
    ...(!isMediaLook(l) || l === "frame" ? { tone } : {}),
    place: place.trim() || undefined,
    time: time.trim() || undefined,
  });
  const style = styleFor(look);
  const text = look === "list" ? finishListBody(body) : body;
  const written = Boolean(body.trim() || place.trim() || time.trim());
  const ready = !sending && (photoLook ? Boolean(media && !media.busy && media.refs.length > 0) : text.trim().length > 0);

  const fields = () => [...(stage.current?.querySelectorAll<HTMLElement>("[data-story-field]") ?? [])];
  // it follows the text itself, so a phone's keyboard never covers it
  const placeNext = () => {
    const at = document.activeElement as HTMLElement | null;
    const all = fields();
    const i = at ? all.indexOf(at) : -1;
    if (!at || i < 0 || !stage.current) return setNext(null);
    const frame = stage.current.getBoundingClientRect();
    const r = at.getBoundingClientRect();
    const low = r.bottom - frame.top > frame.height * 0.78;
    setNext({ top: low ? r.top - frame.top - 52 : r.bottom - frame.top + 10, last: i === all.length - 1 });
  };
  const goNext = () => {
    const at = document.activeElement as HTMLElement | null;
    const all = fields();
    const to = at ? all[all.indexOf(at) + 1] : undefined;
    if (!to) return at?.blur();
    to.focus();
    const range = document.createRange();
    range.selectNodeContents(to);
    range.collapse(false);
    const selection = getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  };
  // the text under the button grows and shrinks as you write
  useEffect(() => {
    const id = requestAnimationFrame(placeNext);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, place, time, look]);

  // the look in use is in view when its tab opens
  useEffect(() => {
    if (tab === "look") document.querySelector("[data-look][aria-checked=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab, look]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (window.history.length > 1) router.back();
      else router.push("/");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const dropMedia = (m: StoryMedia | null) => {
    for (const r of m?.refs ?? []) void fetch(`/api/media/${r.id}`, { method: "DELETE" }).catch(() => {});
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const isVideo = file.type.startsWith("video/");
    if (!isVideo && !file.type.startsWith("image/")) {
      setError("Stories take a photo or a video.");
      return;
    }
    if (isVideo && file.size > VIDEO_LIMIT_MB * 1024 * 1024) {
      setError(`That clip is ${Math.round(file.size / 1024 / 1024)} MB, and stories take up to ${VIDEO_LIMIT_MB} MB. Try a shorter one.`);
      return;
    }
    dropMedia(media);
    const preview = URL.createObjectURL(file);
    if (!photoLook) setLook("caption");
    setMedia({ kind: isVideo ? "video" : "image", preview, refs: [], busy: true });
    setFocal({ x: 0.5, y: 0.5 });
    setZoom(1);
    try {
      if (isVideo) {
        const [id, poster] = await Promise.all([uploadVideo(file), makePoster(file)]);
        const refs: StoryMedia["refs"] = [{ id, width: poster.width || undefined, height: poster.height || undefined }];
        const posterId = poster.blob ? await uploadImage(poster.blob, "poster.jpg").catch(() => null) : null;
        if (posterId) refs.push({ id: posterId });
        setMedia({ kind: "video", preview, refs, busy: false });
      } else {
        const id = await uploadImage(await compressImage(file, 1600), "story.jpg");
        if (!id) throw new Error("The photo didn't upload. Try again.");
        setMedia({ kind: "image", preview, refs: [{ id }], busy: false });
      }
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      setMedia(null);
    }
  };

  // drag to move the picture in the frame, pinch (or the wheel) to zoom; the text stays put
  const restart = (el: HTMLElement) => {
    const pts = [...pointers.current.values()];
    if (pts.length === 0) {
      gesture.current = null;
      return;
    }
    const r = el.getBoundingClientRect();
    const [a, b] = pts;
    gesture.current = {
      x: a.x,
      y: a.y,
      dist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0,
      focal,
      zoom,
      w: r.width,
      h: r.height,
    };
  };
  const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
  const mediaGestures: React.HTMLAttributes<HTMLDivElement> = {
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      restart(e.currentTarget);
    },
    onPointerMove: (e) => {
      if (!pointers.current.has(e.pointerId) || !gesture.current) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const g = gesture.current;
      const [a, b] = [...pointers.current.values()];
      if (b && g.dist > 0) {
        setZoom(Math.min(4, Math.max(1, (g.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / g.dist)));
      } else {
        const k = 1.6 / g.zoom;
        setFocal({ x: clamp01(g.focal.x - ((a.x - g.x) / g.w) * k), y: clamp01(g.focal.y - ((a.y - g.y) / g.h) * k) });
      }
    },
    onPointerUp: (e) => {
      pointers.current.delete(e.pointerId);
      restart(e.currentTarget);
    },
    onPointerCancel: (e) => {
      pointers.current.delete(e.pointerId);
      restart(e.currentTarget);
    },
    onWheel: (e) => setZoom((z) => Math.min(4, Math.max(1, z * (1 - e.deltaY * 0.0015)))),
  };

  const picture = (small = false) =>
    media?.kind === "video" ? (
      <video src={media.preview} autoPlay={!small} preload="metadata" muted loop playsInline className="size-full" style={mediaStyle(style)} />
    ) : media ? (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={media.preview} alt="" className="size-full" style={mediaStyle(style)} />
    ) : (
      <div className="size-full bg-[#A39C8E]" />
    );

  const hasTone = !photoLook || look === "frame";
  const hint =
    photoLook && !media && written
      ? "Add a photo or video to share this one"
      : photoLook && media
        ? "Drag or pinch the picture to frame it"
        : written
          ? "Empty text won\u2019t show when you share"
          : "Tap the faint text to write";

  return (
    <form
      ref={formRef}
      action={createPostAction}
      onSubmit={() => {
        setSending(true);
        // a photo added and then left for a look without one doesn't go out
        if (!photoLook) dropMedia(media);
      }}
      className="fixed inset-0 z-50 flex flex-col items-center gap-2.5 overflow-y-auto bg-background px-3.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-foreground"
    >
      <input type="hidden" name="kind" value="story" />
      <input type="hidden" name="body" value={text} />
      <input type="hidden" name="story_style" value={JSON.stringify(style)} />
      <input type="hidden" name="media" value={JSON.stringify(photoLook ? (media?.refs ?? []) : [])} />
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="flex w-full max-w-[440px] shrink-0 items-center justify-between">
        <Button type="button" variant="secondary" size="icon-lg" aria-label="Close" onClick={() => close()}>
          <X className="size-5" />
        </Button>
        <Button type="submit" size="lg" disabled={!ready}>
          {sending ? "Sharing\u2026" : "Share"}
        </Button>
      </div>

      {/* the story, as it will look */}
      <div
        ref={stage}
        className="relative aspect-[9/16] w-[min(100%,calc((100dvh-316px)*9/16))] min-w-[200px] shrink-0"
        onFocus={placeNext}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setNext(null);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing || !(e.target as HTMLElement).dataset.single) return;
          e.preventDefault();
          goNext();
        }}
      >
        <div className="absolute inset-0 overflow-hidden rounded-[20px] ring-1 ring-foreground/10">
          <StoryCanvas
            style={{ ...style, place, time }}
            body={body}
            media={picture()}
            mediaGestures={media ? mediaGestures : undefined}
            edit={{ onBody: setBody, onPlace: setPlace, onTime: setTime }}
          />
          <span
            className="pointer-events-none absolute inset-x-4 top-4 truncate text-[13px] font-medium"
            style={{ color: hasTone ? TONES[tone].ink : "#fff" }}
          >
            {author}
          </span>
        </div>
        {photoLook && !media && (
          // in the part of the picture that no words cover
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={`absolute left-1/2 z-10 h-11 -translate-1/2 rounded-xl bg-[#FAF8F4] px-4 text-[15px] font-medium whitespace-nowrap text-[#0F1D36] ${look === "cover" ? "top-[70%]" : "top-[38%]"}`}
          >
            Add a photo or video
          </button>
        )}
        {media?.busy && photoLook && (
          <span className="absolute top-14 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-[12.5px] text-white">Uploading</span>
        )}
        {next && (
          <Button
            type="button"
            className="absolute right-2.5 z-10"
            style={{ top: next.top }}
            // keep the text focused, so the keyboard stays up on the way to the next one
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={goNext}
          >
            {next.last ? "Done" : "Next"}
          </Button>
        )}
      </div>

      <p role="status" className={`min-h-5 shrink-0 text-center text-[13.5px] ${error ? "text-destructive" : "text-muted-foreground"}`}>
        {error ?? hint}
      </p>

      <div className="no-scrollbar flex h-[136px] w-full max-w-[440px] shrink-0 items-center gap-2.5 overflow-x-auto px-1 py-1 *:first:ml-auto *:last:mr-auto" role={tab === "photo" ? undefined : "radiogroup"} aria-label={tab === "look" ? "Look" : tab === "colour" ? "Colour" : undefined}>
        {tab === "look" &&
          LOOKS.map((l) => (
            <button
              key={l.look}
              type="button"
              role="radio"
              data-look={l.look}
              aria-checked={look === l.look}
              aria-label={l.label}
              onClick={() => setLook(l.look)}
              className={`w-16 shrink-0 self-start text-[11.5px] leading-tight outline-none ${look === l.look ? "font-semibold" : "text-muted-foreground"}`}
            >
              <span
                className={`pointer-events-none mx-auto mb-1.5 block aspect-[9/16] w-[54px] overflow-hidden rounded-lg text-left font-normal ring-1 ring-foreground/10 ${look === l.look ? "outline-2 outline-offset-2 outline-highlight" : ""}`}
              >
                <StoryCanvas style={styleFor(l.look)} body={body} media={picture(true)} ghost />
              </span>
              {l.label}
            </button>
          ))}
        {tab === "photo" && (
          <>
            <Button type="button" variant="secondary" size="lg" onClick={() => fileRef.current?.click()}>
              {media ? "Change" : "Add a photo or video"}
            </Button>
            {media && (
              <Button type="button" variant="secondary" size="lg" onClick={() => { dropMedia(media); setMedia(null); }}>
                Remove
              </Button>
            )}
          </>
        )}
        {tab === "colour" &&
          (hasTone ? (
            TONE_ORDER.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tone === t}
                aria-label={TONES[t].label}
                title={TONES[t].label}
                onClick={() => setTone(t)}
                className={`size-11 shrink-0 rounded-full ring-1 ring-foreground/15 ring-inset ${tone === t ? "outline-2 outline-offset-2 outline-highlight" : ""}`}
                style={{ background: TONES[t].bg }}
              />
            ))
          ) : (
            <p className="text-[14px] text-muted-foreground">The picture is the colour in this look.</p>
          ))}
      </div>

      <div className="grid w-full max-w-[440px] shrink-0 grid-cols-3 rounded-xl border bg-card p-1">
        {(["look", "photo", "colour"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`h-10 rounded-lg text-[14.5px] font-medium ${tab === t ? "bg-tonal" : "text-muted-foreground"}`}
          >
            {t === "look" ? "Look" : t === "photo" ? "Photo" : "Colour"}
          </button>
        ))}
      </div>
    </form>
  );
}
