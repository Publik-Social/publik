"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ImageIcon, Trash2, X } from "lucide-react";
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
  guessTextLook,
  isMediaLook,
  type MediaLook,
  type StoryStyle,
  type StoryTone,
  type TextLook,
} from "@/lib/story-style";

/**
 * The story editor (new-post workshop, 2026-12-20): full screen, and what
 * she sees is the story. It opens straight into typing a text story on
 * paper; the photo button turns it into a photo or video story with the
 * text laid over the picture. Text stories pick a tone (paper, night and
 * four matte colours); the look is guessed from the text until she picks
 * one. Stories go to her followers and are gone after 24 hours.
 */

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
  const [textLook, setTextLook] = useState<TextLook | null>(null);
  const [mediaLook, setMediaLook] = useState<MediaLook>("caption");
  const [focal, setFocal] = useState({ x: 0.5, y: 0.5 });
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; dist: number; focal: { x: number; y: number }; zoom: number; w: number; h: number } | null>(null);
  const [media, setMedia] = useState<StoryMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);

  // a hard load has nowhere to go back to
  const close = () => (window.history.length > 1 ? router.back() : router.push("/"));

  const look = media ? mediaLook : (textLook ?? guessTextLook(body));
  const style: StoryStyle = isMediaLook(look) ? { v: 1, look, focal, zoom } : { v: 1, look, tone };
  const ready = !sending && (media ? !media.busy && media.refs.length > 0 : body.trim().length > 0);

  // her clock, not the server's: set after mount
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setStartedAt(new Date().toISOString()), []);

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

  const picture =
    media?.kind === "video" ? (
      <video src={media.preview} autoPlay muted loop playsInline className="size-full" style={mediaStyle(style)} />
    ) : media ? (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={media.preview} alt="" className="size-full" style={mediaStyle(style)} />
    ) : null;

  const looks = media ? MEDIA_LOOKS : TEXT_LOOKS;

  return (
    <form
      ref={formRef}
      action={createPostAction}
      onSubmit={() => setSending(true)}
      className="fixed inset-0 z-50 flex flex-col items-center bg-[#0b0f17] text-white"
    >
      <input type="hidden" name="kind" value="story" />
      <input type="hidden" name="body" value={body} />
      <input type="hidden" name="story_style" value={JSON.stringify(style)} />
      <input type="hidden" name="media" value={JSON.stringify(media?.refs ?? [])} />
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

      {/* the story, as it will look */}
      <div className="relative w-[min(100vw,calc((100dvh-128px)*9/16))] flex-1 sm:mt-4 sm:max-h-[calc(100dvh-144px)] sm:flex-none sm:aspect-[9/16]">
        <div className="absolute inset-0 overflow-hidden sm:rounded-[22px]">
          <StoryCanvas
            key={media ? "media" : "text"}
            style={style}
            body={body}
            publishedAt={startedAt}
            author={author}
            media={picture}
            mediaGestures={media ? mediaGestures : undefined}
            guides={Boolean(media)}
            editable={{
              onChange: setBody,
              placeholder: media
                ? "Add a caption (optional)"
                : look === "list"
                  ? "A title on the first line\nThen one thing per line\nPress Return for the next"
                  : "Write something. It fills the page.",
              autoFocus: true,
            }}
          />
        </div>
        <div className="absolute inset-x-3 top-3 z-10 flex justify-between">
          <Round label="Close" onClick={() => close()} light={!media && (tone === "paper" || tone === "blush" || tone === "sage" || tone === "ochre")}>
            <X className="size-5" />
          </Round>
          <span className="flex gap-2">
            {media && (
              <Round label="Remove the picture" onClick={() => { dropMedia(media); setMedia(null); }}>
                <Trash2 className="size-[17px]" />
              </Round>
            )}
            <Round
              label={media ? "Choose another photo or video" : "Add a photo or video"}
              onClick={() => fileRef.current?.click()}
              light={!media && (tone === "paper" || tone === "blush" || tone === "sage" || tone === "ochre")}
            >
              <ImageIcon className="size-[18px]" />
            </Round>
          </span>
        </div>
        {media?.busy && (
          <span className="absolute top-16 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 font-mono text-[10.5px] tracking-[0.08em] uppercase">
            Uploading
          </span>
        )}
      </div>

      {/* looks, tones, share */}
      <div className="w-[min(100vw,440px)] shrink-0 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {looks.length > 1 && (
          <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto" role="radiogroup" aria-label="Look">
            {looks.map((l) => (
              <button
                key={l.look}
                type="button"
                role="radio"
                aria-checked={look === l.look}
                onClick={() => (media ? setMediaLook(l.look as MediaLook) : setTextLook(l.look as TextLook))}
                className={`h-8 shrink-0 rounded-[9px] px-3 text-[13px] font-medium ${look === l.look ? "bg-white text-black" : "bg-white/12 text-white/85"}`}
              >
                {l.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          {media ? (
            <span className="text-[12.5px] text-white/60">Drag or pinch the picture to frame it</span>
          ) : (
            <span className="flex gap-2" role="radiogroup" aria-label="Colour">
              {TONE_ORDER.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={tone === t}
                  aria-label={TONES[t].label}
                  title={TONES[t].label}
                  onClick={() => setTone(t)}
                  className={`size-[30px] rounded-full ring-1 ring-white/25 ring-inset ${tone === t ? "outline-2 outline-offset-2 outline-white" : ""}`}
                  style={{ background: TONES[t].bg }}
                />
              ))}
            </span>
          )}
          <button
            type="submit"
            disabled={!ready}
            className="h-9 shrink-0 rounded-lg bg-[#FAF8F4] px-5 text-[14px] font-semibold text-[#0F1D36] disabled:opacity-40"
          >
            {sending ? "Sharing…" : "Share"}
          </button>
        </div>
        {error && <p className="mt-2 text-[13px] text-[#F3C9C2]">{error}</p>}
      </div>
    </form>
  );
}

function Round({ label, onClick, light, children }: { label: string; onClick: () => void; light?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex size-9 items-center justify-center rounded-full backdrop-blur-md ${light ? "bg-[#0F1D36]/8 text-[#0F1D36]" : "bg-black/40 text-white"}`}
    >
      {children}
    </button>
  );
}
