"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ImageUp, Scissors, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StoryCanvas } from "@/components/story-canvas";
import { handedUsed, takeHanded, type Box } from "@/lib/handed-post";
import { mediaStyle } from "@/lib/story-style";
import { useSendPost } from "@/lib/use-send-post";
import { photoGrounds } from "@/lib/photo-colours";
import { compressImage, uploadImage } from "@/lib/upload-image";
import type { Range } from "@/lib/trim-video";
import { makePoster, uploadVideo, VIDEO_LIMIT_MB } from "@/lib/video-poster";
import { VideoTrimmer } from "./video-trimmer";
import {
  MEDIA_LOOKS,
  TEXT_LOOKS,
  TONES,
  TONE_ORDER,
  finishWords,
  hasTone,
  isMediaLook,
  secondFrame,
  PAGE_HEIGHT,
  PEN_COLOURS,
  PEN_MAX_POINTS,
  STORY_AT,
  contrast,
  STORY_FONTS,
  storyColours,
  type PenColour,
  type PenLine,
  type StoryAt,
  type StoryFont,
  type StoryGround,
  type StoryLook,
  type StoryStyle,
  type StoryTone,
} from "@/lib/story-style";

/**
 * The story editor. What you see is the story. Every place for words shows a
 * faint prompt until something is written there, and what is left empty
 * isn't in the story that goes out. A look is chosen from small pictures of
 * your own words and photo, and never changes by itself. Stories go to
 * your followers and are gone after 24 hours.
 */

const ANY_MEDIA = "image/*,video/mp4,video/webm,video/quicktime,video/*";
type Tab = "look" | "photo" | "colour" | "font" | "pen";
const LOOKS: { look: StoryLook; label: string }[] = [...TEXT_LOOKS, ...MEDIA_LOOKS];

type StoryMedia = {
  kind: "image" | "video";
  preview: string;
  refs: { id: string; width?: number; height?: number }[];
  busy: boolean;
  /** the file she picked, and the part of it that was cut out, to trim again */
  source: File;
  part: Range | null;
};

const CENTRE = { x: 0.5, y: 0.5 };
const forget = (m: StoryMedia | null) => {
  for (const r of m?.refs ?? []) void fetch(`/api/media/${r.id}`, { method: "DELETE" }).catch(() => {});
};

/** One picture or clip in the story: choosing it, uploading it, and framing it. */
function usePicture(setError: (message: string | null) => void) {
  const [media, setMedia] = useState<StoryMedia | null>(null);
  const [focal, setFocal] = useState(CENTRE);
  const [zoom, setZoom] = useState(1);
  /** the video she is choosing a part of */
  const [trimming, setTrimming] = useState<{ file: File; part: Range | null } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; dist: number; focal: { x: number; y: number }; zoom: number; w: number; h: number } | null>(null);

  const pick = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const isVideo = file.type.startsWith("video/");
    if (!isVideo && !file.type.startsWith("image/")) {
      setError("Stories take a photo or a video.");
      return;
    }
    // too big to go up as it is: she picks a part, and it's made to fit
    if (isVideo && file.size > VIDEO_LIMIT_MB * 1024 * 1024) {
      setTrimming({ file, part: null });
      return;
    }
    setFocal(CENTRE);
    setZoom(1);
    void put(file, file, null);
  };

  const trimmed = (clip: File, part: Range | null) => {
    if (!trimming) return;
    setTrimming(null);
    // the same video cut again keeps its framing
    if (trimming.file !== media?.source) {
      setFocal(CENTRE);
      setZoom(1);
    }
    void put(clip, trimming.file, part);
  };

  const put = async (file: File, source: File, part: Range | null) => {
    const isVideo = file.type.startsWith("video/");
    forget(media);
    const preview = URL.createObjectURL(file);
    const base = { preview, source, part };
    setMedia({ ...base, kind: isVideo ? "video" : "image", refs: [], busy: true });
    try {
      if (isVideo) {
        const [id, poster] = await Promise.all([uploadVideo(file), makePoster(file)]);
        const refs: StoryMedia["refs"] = [{ id, width: poster.width || undefined, height: poster.height || undefined }];
        const posterId = poster.blob ? await uploadImage(poster.blob, "poster.jpg").catch(() => null) : null;
        if (posterId) refs.push({ id: posterId });
        setMedia({ ...base, kind: "video", refs, busy: false });
      } else {
        const id = await uploadImage(await compressImage(file, 1600), "story.jpg");
        if (!id) throw new Error("The photo didn't upload. Try again.");
        setMedia({ ...base, kind: "image", refs: [{ id }], busy: false });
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
  const gestures: React.HTMLAttributes<HTMLDivElement> = {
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

  const remove = () => {
    forget(media);
    setMedia(null);
  };

  return { media, focal, zoom, gestures: media ? gestures : undefined, pick, remove, trimming, setTrimming, trimmed };
}
type Picture = ReturnType<typeof usePicture>;

export function StoryEditor({ author }: { author: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState("");
  /** Side by side: the other half */
  const [second, setSecond] = useState("");
  const [step, setStep] = useState("");
  const [at, setAt] = useState<StoryAt>("middle");
  const [tone, setTone] = useState<StoryTone>("paper");
  /** a ground from the photo, instead of a tone */
  const [ground, setGround] = useState<StoryGround | null>(null);
  const [font, setFont] = useState<StoryFont | null>(null);
  const [pen, setPen] = useState<PenLine[]>([]);
  /** null = whichever shows best on this story */
  const [penColour, setPenColour] = useState<PenColour | null>(null);
  const [look, setLook] = useState<StoryLook>("paper");
  const [place, setPlace] = useState("");
  const [time, setTime] = useState("");
  /** a photo stands on its own: a place and time come with it only when asked for */
  const [placeOn, setPlaceOn] = useState(false);
  const [tab, setTab] = useState<Tab>("look");
  const stage = useRef<HTMLDivElement>(null);
  /** whether a text was being written when this tap began */
  const wasWriting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const { send, sending, failed } = useSendPost({
    onSent: () => {
      if (handedFrom.current) handedUsed(handedFrom.current);
      // a photo added and then left for a look without it doesn't go out
      for (const p of [one, two]) if (!used.includes(p)) forget(p.media);
    },
  });
  const one = usePicture(setError);
  const two = usePicture(setError);
  /** which picture the file dialog is for */
  const [into, setInto] = useState<1 | 2>(1);

  // what she had begun in the post box comes along: her words, and the photos or the video
  const handedFrom = useRef<Box | null>(null);
  useEffect(() => {
    const begun = takeHanded();
    if (!begun) return;
    handedFrom.current = begun.from;
    const words = begun.text.trim();
    const [first, next] = begun.files;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it waits in memory, for this editor to open
    if (words) setBody(words);
    if (!first) return;
    setLook(words ? "caption" : next ? "two" : "plain");
    one.pick(first);
    if (next && !words) two.pick(next);
    // once, when the editor opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a hard load has nowhere to go back to
  const close = () => (window.history.length > 1 ? router.back() : router.push("/"));

  const photoLook = isMediaLook(look);
  const pair = look === "two";
  // Two photos with only the second one chosen is a story with one photo
  const lead = pair && !one.media ? two : one;
  const styleFor = (l: StoryLook, first: Picture = one): StoryStyle => ({
    v: 1,
    look: l,
    ...(isMediaLook(l) ? { focal: first.focal, zoom: first.zoom } : {}),
    ...(l === "two" ? { focal2: two.focal, zoom2: two.zoom } : {}),
    ...(l === "title" ? { at } : {}),
    ...(l === "step" ? { step } : {}),
    ...(hasTone(l) ? { tone, ground: ground ?? undefined } : {}),
    font: font ?? undefined,
    pen: pen.length > 0 ? pen : undefined,
    place,
    time,
  });
  const style = styleFor(look);
  const words = finishWords(look, body, second);
  const sent: StoryStyle = { ...styleFor(look, lead), skip: words.skip };
  const written = Boolean(words.body.trim() || place.trim() || time.trim());
  const used = !photoLook ? [] : pair ? [one, two].filter((p) => p.media) : one.media ? [one] : [];
  const clipInPair = pair && one.media?.kind === "video";
  const ready =
    !sending &&
    (photoLook
      ? used.length > 0 && !clipInPair && used.every((p) => p.media && !p.media.busy && p.media.refs.length > 0)
      : words.body.trim().length > 0);
  const choose = (n: 1 | 2) => {
    setInto(n);
    // the dialog must open within this tap, before the input re-renders
    if (fileRef.current) {
      fileRef.current.accept = n === 2 || pair ? "image/*" : ANY_MEDIA;
      fileRef.current.click();
    }
  };

  // written in a look without a photo, they stay when a photo comes in
  const onPlace = (t: string) => {
    setPlace(t);
    if (t) setPlaceOn(true);
  };
  const onTime = (t: string) => {
    setTime(t);
    if (t) setPlaceOn(true);
  };
  const removePhoto = (p: Picture) => {
    p.remove();
    setGround(null);
  };
  const togglePlace = () => {
    if (placeOn) {
      setPlace("");
      setTime("");
      setPlaceOn(false);
      return;
    }
    // drawn before this tap ends: iOS opens the keyboard only from within a tap
    flushSync(() => setPlaceOn(true));
    stage.current?.querySelector<HTMLElement>("[data-small]")?.focus();
  };

  const writing = () => {
    const at = document.activeElement;
    return at instanceof HTMLElement && at.dataset.storyField !== undefined ? at : null;
  };

  const penNow: PenColour = penColour ?? (!hasTone(look) || contrast(storyColours(style).bg, PEN_COLOURS.white.hex) > 4.5 ? "white" : "ink");
  const penFull = pen.reduce((n, l) => n + l.p.length / 2, 0) >= PEN_MAX_POINTS;
  const penAt = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const within = (v: number, max: number) => Math.round(Math.min(max, Math.max(0, v * max)));
    return [within((e.clientX - r.left) / r.width, 1000), within((e.clientY - r.top) / r.height, PAGE_HEIGHT)];
  };
  const drawing = useRef(false);

  // colours out of the first photo there is
  const source = one.media?.kind === "image" ? one.media.preview : two.media?.preview;
  const [fromPhoto, setFromPhoto] = useState<{ source: string; grounds: StoryGround[] } | null>(null);
  useEffect(() => {
    if (!source) return;
    let current = true;
    void photoGrounds(source).then((grounds) => current && setFromPhoto({ source, grounds }));
    return () => {
      current = false;
    };
  }, [source]);
  const grounds = fromPhoto && fromPhoto.source === source ? fromPhoto.grounds : [];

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

  const picture = (p: Picture, frame: Pick<StoryStyle, "focal" | "zoom">, small = false) =>
    p.media?.kind === "video" ? (
      <video src={p.media.preview} autoPlay={!small} preload="metadata" muted loop playsInline className="size-full" style={mediaStyle(frame)} />
    ) : p.media ? (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={p.media.preview} alt="" className="size-full" style={mediaStyle(frame)} />
    ) : (
      <div className="size-full bg-[#A39C8E]" />
    );

  // where "Add a photo" sits: in the part of the picture that no words cover
  const adds: { n: 1 | 2; top: string }[] = !photoLook
    ? []
    : pair
      ? [...(one.media ? [] : [{ n: 1 as const, top: "29%" }]), ...(two.media ? [] : [{ n: 2 as const, top: "73%" }])]
      : one.media
        ? []
        : [{ n: 1, top: look === "cover" ? "70%" : look === "title" ? (at === "middle" ? "25%" : at === "top" ? "66%" : "34%") : look === "plain" || look === "frame" ? "46%" : look === "print" ? "44%" : "38%" }];
  const hint =
    tab === "pen"
      ? penFull
        ? "That\u2019s as much as fits. Undo a line to draw more"
        : "Draw on the story with your finger"
      : clipInPair
      ? "Two photos takes photos, not a video"
      : photoLook && used.length === 0 && written
      ? "Add a photo or video to share this one"
      : photoLook && used.length > 0
        ? "Drag or pinch the picture to frame it"
        : written
          ? "Empty text won\u2019t show when you share"
          : "Tap the faint text to write";

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        send(new FormData(e.currentTarget));
      }}
      // a tap outside the text ends the writing and puts the keyboard away (iOS keeps both otherwise)
      onPointerDownCapture={(e) => {
        const at = writing();
        wasWriting.current = at !== null;
        if (at && !(e.target as HTMLElement).closest("[data-story-field]")) at.blur();
      }}
      className="fixed inset-0 z-50 flex flex-col items-center gap-2.5 overflow-y-auto bg-background px-3.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-foreground"
    >
      <input type="hidden" name="kind" value="story" />
      <input type="hidden" name="body" value={words.body} />
      <input type="hidden" name="story_style" value={JSON.stringify(sent)} />
      <input type="hidden" name="media" value={JSON.stringify(used.flatMap((p) => p.media?.refs ?? []))} />
      <input
        ref={fileRef}
        type="file"
        accept={ANY_MEDIA}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // with nothing written it is the photo that is the story
          if (file && !photoLook) setLook(words.body.trim() ? "caption" : "plain");
          // colours from a photo that is no longer there
          if (file) setGround(null);
          (into === 2 ? two : one).pick(file);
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
        onClick={(e) => {
          // the empty paper is part of the text: a tap there starts writing
          if (wasWriting.current || photoLook || tab === "pen" || (e.target as HTMLElement).closest("[data-story-field], button")) return;
          // the text above the tap; the small line at the foot has to be hit itself
          const texts = [...(stage.current?.querySelectorAll<HTMLElement>("[data-story-field]:not([data-small])") ?? [])];
          (texts.findLast((t) => t.getBoundingClientRect().top <= e.clientY) ?? texts[0])?.focus();
        }}
        onKeyDown={(e) => {
          // Return finishes a one-line text
          if (e.key !== "Enter" || e.nativeEvent.isComposing || !(e.target as HTMLElement).dataset.single) return;
          e.preventDefault();
          (e.target as HTMLElement).blur();
        }}
      >
        <div className="absolute inset-0 overflow-hidden rounded-[20px] ring-1 ring-foreground/10">
          <StoryCanvas
            style={style}
            body={body}
            second={second}
            media={picture(one, one)}
            media2={picture(two, secondFrame(style))}
            mediaGestures={one.gestures}
            mediaGestures2={two.gestures}
            edit={{ onBody: setBody, onSecond: setSecond, onStep: setStep, onPlace, onTime }}
            smallLine={!photoLook || placeOn}
          />
          <span
            className="pointer-events-none absolute inset-x-4 top-4 truncate text-[13px] font-medium"
            style={{ color: hasTone(look) ? storyColours(style).ink : "#fff" }}
          >
            {author}
          </span>
        </div>
        {adds.map((a) => (
          <button
            key={a.n}
            type="button"
            onClick={() => choose(a.n)}
            className="absolute left-1/2 z-10 h-11 -translate-1/2 rounded-xl bg-[#FAF8F4] px-4 text-[15px] font-medium whitespace-nowrap text-[#0F1D36]"
            style={{ top: a.top }}
          >
            {pair || look === "print" ? "Add a photo" : "Add a photo or video"}
          </button>
        ))}
        {tab === "pen" && (
          <div
            className="absolute inset-0 z-20 cursor-crosshair touch-none rounded-[20px]"
            aria-label="Draw on the story"
            role="img"
            onPointerDown={(e) => {
              if (penFull || !e.isPrimary) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drawing.current = true;
              const at = penAt(e);
              setPen((lines) => [...lines, { c: penNow, p: at }]);
            }}
            onPointerMove={(e) => {
              if (!drawing.current || penFull || !e.isPrimary) return;
              const [x, y] = penAt(e);
              setPen((lines) => {
                const line = lines.at(-1);
                // a point only once the pen has moved a little
                if (!line || Math.hypot(x - line.p.at(-2)!, y - line.p.at(-1)!) < 9) return lines;
                return [...lines.slice(0, -1), { ...line, p: [...line.p, x, y] }];
              });
            }}
            onPointerUp={() => (drawing.current = false)}
            onPointerCancel={() => (drawing.current = false)}
          />
        )}
        {used.some((p) => p.media?.busy) ? (
          <span className="absolute top-14 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-[12.5px] text-white">Uploading</span>
        ) : (
          // two pictures are always photos, so a clip is the only one there
          tab !== "pen" &&
          !pair &&
          used[0]?.media?.kind === "video" && (
            <button
              type="button"
              onClick={() => one.media && one.setTrimming({ file: one.media.source, part: one.media.part })}
              className="absolute top-12 left-1/2 z-10 flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/55 px-3.5 text-[13px] font-medium text-white hover:bg-black/70"
            >
              <Scissors className="size-3.5" />
              Trim
            </button>
          )
        )}
      </div>

      <p role="status" className={`min-h-5 shrink-0 text-center text-[13.5px] ${error || failed ? "text-destructive" : "text-muted-foreground"}`}>
        {error ?? (failed ? "That didn\u2019t go through. Your story is still here, so try again." : hint)}
      </p>

      <div className="no-scrollbar flex h-[136px] w-full max-w-[440px] shrink-0 items-center gap-2.5 overflow-x-auto px-1 py-1 *:first:ml-auto *:last:mr-auto" role={tab === "photo" || tab === "pen" ? undefined : "radiogroup"} aria-label={tab === "look" ? "Look" : tab === "colour" ? "Colour" : tab === "font" ? "Font" : undefined}>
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
                <StoryCanvas style={styleFor(l.look)} body={body} second={second} media={picture(one, one, true)} media2={picture(two, secondFrame(styleFor("two")), true)} ghost smallLine={!isMediaLook(l.look) || placeOn} />
              </span>
              {l.label}
            </button>
          ))}
        {tab === "photo" && (
          <div className="flex shrink-0 flex-col items-center gap-3">
            <div className="flex gap-2.5">
              {pair
                ? // two of everything: short, so that both photos fit side by side on a phone
                  [one, two].map((p, i) => (
                    <div key={i} role="group" aria-label={i === 0 ? "First photo" : "Second photo"} className={`flex items-center gap-1.5 ${i === 1 ? "ml-2.5" : ""}`}>
                      <span className="mr-0.5 text-[13px] text-muted-foreground">{i === 0 ? "First" : "Second"}</span>
                      {p.media ? (
                        <>
                          <Button type="button" variant="secondary" size="icon-lg" aria-label="Change photo" title="Change photo" onClick={() => choose(i === 0 ? 1 : 2)}>
                            <ImageUp className="size-5" />
                          </Button>
                          <Button type="button" variant="secondary" size="icon-lg" aria-label="Remove photo" title="Remove photo" onClick={() => removePhoto(p)}>
                            <Trash2 className="size-5" />
                          </Button>
                        </>
                      ) : (
                        <Button type="button" variant="secondary" size="lg" onClick={() => choose(i === 0 ? 1 : 2)}>
                          Add
                        </Button>
                      )}
                    </div>
                  ))
                : (
                    <>
                      <Button type="button" variant="secondary" size="lg" onClick={() => choose(1)}>
                        {one.media ? "Change" : "Add a photo or video"}
                      </Button>
                      {one.media && (
                        <Button type="button" variant="secondary" size="lg" onClick={() => removePhoto(one)}>
                          Remove
                        </Button>
                      )}
                    </>
                  )}
            </div>
            <div className="flex gap-2.5">
            {look === "title" &&
              STORY_AT.map((a) => (
                <Button key={a} type="button" variant={at === a ? "default" : "secondary"} size="lg" aria-pressed={at === a} onClick={() => setAt(a)}>
                  {a === "top" ? "Top" : a === "middle" ? "Middle" : "Bottom"}
                </Button>
              ))}
              {photoLook && (
                <Button type="button" variant="secondary" size="lg" onClick={togglePlace}>
                  {placeOn ? "Remove" : "Add"} {look === "title" ? "place" : "place and time"}
                </Button>
              )}
            </div>
          </div>
        )}
        {tab === "colour" &&
          (hasTone(look) ? (
            <div className="flex shrink-0 flex-col items-center gap-3">
              <div className="flex gap-2.5">
                {TONE_ORDER.map((t) => (
                  <Swatch key={t} label={TONES[t].label} checked={!ground && tone === t} colours={TONES[t]} onClick={() => { setTone(t); setGround(null); }} />
                ))}
              </div>
              {grounds.length > 0 && (
                <div className="flex items-center gap-2.5">
                  <span className="text-[13px] text-muted-foreground">From your photo</span>
                  {grounds.map((g, i) => (
                    <Swatch key={g.bg} label={`From your photo, ${i + 1}`} checked={ground?.bg === g.bg} colours={g} split onClick={() => setGround(g)} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[14px] text-muted-foreground">The picture is the colour in this look.</p>
          ))}
        {tab === "pen" && (
          <div className="flex shrink-0 flex-col items-center gap-3">
            <div className="flex gap-2.5" role="radiogroup" aria-label="Pen colour">
              {(Object.keys(PEN_COLOURS) as PenColour[]).map((c) => (
                <Swatch key={c} label={PEN_COLOURS[c].label} checked={penNow === c} colours={{ bg: PEN_COLOURS[c].hex, ink: "" }} onClick={() => setPenColour(c)} />
              ))}
            </div>
            <div className="flex gap-2.5">
              <Button type="button" variant="secondary" size="lg" disabled={pen.length === 0} onClick={() => setPen((l) => l.slice(0, -1))}>
                Undo
              </Button>
              <Button type="button" variant="secondary" size="lg" disabled={pen.length === 0} onClick={() => setPen([])}>
                Clear all
              </Button>
            </div>
          </div>
        )}
        {tab === "font" &&
          STORY_FONTS.map((f) => (
            <button
              key={f.label}
              type="button"
              role="radio"
              aria-checked={font === f.font}
              onClick={() => setFont(f.font)}
              className={`h-11 shrink-0 rounded-xl border px-4 text-[17px] whitespace-nowrap ${font === f.font ? "border-transparent bg-action text-action-foreground" : "border-tonal-edge bg-tonal"}`}
              style={{ fontFamily: f.family }}
            >
              {f.label}
            </button>
          ))}
      </div>

      <div className="grid w-full max-w-[440px] shrink-0 grid-cols-5 rounded-xl border bg-card p-1">
        {(["look", "photo", "colour", "font", "pen"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`h-10 rounded-lg text-[14.5px] font-medium ${tab === t ? "bg-tonal" : "text-muted-foreground"}`}
          >
            {t === "look" ? "Look" : t === "photo" ? "Photo" : t === "colour" ? "Colour" : t === "font" ? "Font" : "Pen"}
          </button>
        ))}
      </div>

      {[one, two].map(
        (p) =>
          p.trimming && (
            <VideoTrimmer
              key={p === one ? 1 : 2}
              file={p.trimming.file}
              initial={p.trimming.part}
              tooBig={p.trimming.file.size > VIDEO_LIMIT_MB * 1024 * 1024}
              longer=""
              onClose={() => p.setTrimming(null)}
              onDone={p.trimmed}
            />
          ),
      )}
    </form>
  );
}

function Swatch({ label, checked, colours, split = false, onClick }: { label: string; checked: boolean; colours: StoryGround; split?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`size-11 shrink-0 rounded-full ring-1 ring-foreground/15 ring-inset ${checked ? "outline-2 outline-offset-2 outline-highlight" : ""}`}
      // the photo's come as pairs: the ground, and a corner in the colour of the words
      style={{ background: split ? `linear-gradient(135deg, ${colours.bg} 64%, ${colours.ink} 64%)` : colours.bg }}
    />
  );
}
