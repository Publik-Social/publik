"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { useImageFrame } from "@/components/framed-image";

/**
 * Instagram-style media frame, shaped by the first image (landscape stays
 * landscape; cropped only past 1.91:1 or 4:5): one image fills it; several become
 * a carousel (scroll-snap swipe on touch, arrows on desktop, dot indicators).
 * A click on the frame opens the post — in the overlay when browsing, or the
 * permalink page on direct loads (linked=false inside the overlay).
 */
export function PhotoCarousel({
  postId,
  media,
  linked = true,
  onSelect,
  whole = false,
}: {
  postId?: string;
  media: { path: string; alt_text: string | null }[];
  /** navigation affordance; ignored when onSelect is provided */
  linked?: boolean;
  /** when set, a slide tap hands back the tapped index (lightbox) instead of navigating */
  onSelect?: (index: number) => void;
  /** show every photo uncropped (the full page): the frame takes the tallest
   * photo's shape, each photo fits inside it, never taller than the screen */
  whole?: boolean;
}) {
  const router = useRouter();
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const count = media.length;
  const frame = useImageFrame();
  // whole: every photo's width/height, measured as each loads
  const imgs = useRef<(HTMLImageElement | null)[]>([]);
  const [ratios, setRatios] = useState<(number | null)[]>(() => media.map(() => null));
  // pictures their server no longer serves (moved, expired links, server down)
  const [failed, setFailed] = useState<Set<number>>(() => new Set());
  const measure = (i: number) => {
    const img = imgs.current[i];
    if (!img?.naturalWidth || !img.naturalHeight) return;
    const r = img.naturalWidth / img.naturalHeight;
    setRatios((prev) => (prev[i] === r ? prev : prev.map((v, j) => (j === i ? r : v))));
  };
  useEffect(() => {
    if (!whole) return;
    imgs.current.forEach((img, i) => img?.complete && measure(i));
  }, [whole]);
  const known = ratios.filter((r): r is number => r != null);
  const wholeRatio = known.length ? Math.min(1.91, Math.max(9 / 16, Math.min(...known))) : 4 / 5;

  const goTo = (i: number) => {
    const el = scroller.current;
    if (!el) return;
    const target = Math.max(0, Math.min(count - 1, i));
    el.scrollTo({ left: target * el.clientWidth, behavior: "smooth" });
    setIndex(target);
  };

  const onScroll = () => {
    const el = scroller.current;
    if (!el || el.clientWidth === 0) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index) setIndex(i);
  };

  const open = () => {
    if (onSelect) onSelect(index);
    else if (linked && postId) router.push(`/posts/${postId}`);
  };

  const arrow =
    "absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow-md backdrop-blur transition-opacity hover:bg-white disabled:pointer-events-none disabled:opacity-0 sm:opacity-0 sm:group-hover/carousel:opacity-100 sm:disabled:opacity-0";

  return (
    <div
      className={`group/carousel relative w-full overflow-hidden rounded-2xl bg-muted ring-1 ring-border ${whole ? "max-h-[80vh]" : ""}`}
      style={{ aspectRatio: whole ? wholeRatio : frame.ratio }}
      data-slot="photo-carousel"
    >
      <div
        ref={scroller}
        role="group"
        aria-label={`Images for this post, ${count} image${count === 1 ? "" : "s"}`}
        aria-roledescription="carousel"
        className="no-scrollbar flex h-full w-full cursor-zoom-in overflow-x-auto snap-x snap-mandatory"
        onScroll={onScroll}
        onClick={open}
      >
        {media.map((m, i) => (
          <div key={i} className="h-full w-full shrink-0 snap-center" aria-hidden={i !== index}>
            {failed.has(i) ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center text-[13.5px] text-muted-foreground">
                <ImageOff className="size-6" strokeWidth={1.5} />
                <span className="line-clamp-3">{m.alt_text ? `Image couldn't load: ${m.alt_text}` : "This image couldn't load"}</span>
              </div>
            ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              ref={
                whole
                  ? (el) => {
                      imgs.current[i] = el;
                    }
                  : i === 0
                    ? frame.ref
                    : undefined
              }
              onLoad={whole ? () => measure(i) : i === 0 ? frame.onLoad : undefined}
              src={m.path}
              alt={m.alt_text ?? ""}
              loading="lazy"
              draggable={false}
              onError={() => setFailed((prev) => new Set(prev).add(i))}
              className={`h-full w-full select-none ${whole ? "object-contain" : "object-cover"}`}
            />
            )}
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous image"
            className={`${arrow} left-2.5`}
            onClick={(e) => {
              e.stopPropagation();
              goTo(index - 1);
            }}
            disabled={index === 0}
          >
            <ChevronLeft className="size-4" strokeWidth={2.5} />
          </button>
          <button
            type="button"
            aria-label="Next image"
            className={`${arrow} right-2.5`}
            onClick={(e) => {
              e.stopPropagation();
              goTo(index + 1);
            }}
            disabled={index === count - 1}
          >
            <ChevronRight className="size-4" strokeWidth={2.5} />
          </button>
          <div className="absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[12px] font-medium text-white backdrop-blur-sm">
            {index + 1}/{count}
          </div>
          <div className="absolute inset-x-0 bottom-2.5 flex justify-center">
            <div className="flex gap-1.5 rounded-full bg-black/30 px-2 py-1.5 backdrop-blur-sm">
              {media.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Go to image ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-white" : "w-1.5 bg-white/55"}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    goTo(i);
                  }}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
