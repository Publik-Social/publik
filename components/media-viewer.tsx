"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { TagText } from "@/components/rich-text";
import { ActorAvatar } from "@/components/actor-avatar";

export type ViewerMedia = { url: string; type: "image" | "video"; alt?: string | null; poster?: string | null };

/**
 * The one way photos and videos open, for her posts and the feed alike.
 *
 * Desktop: the media as large as the screen allows, never cropped, on a
 * deep ink backdrop; beside it a paper panel with who, when, the caption in
 * the reading serif, and one quiet link out. Phones: the media full width,
 * the same details in a sheet below that opens up when the caption is long.
 * Close: ✕, Escape, or a click on the backdrop. Carousels: arrows, keys,
 * swipe, and "2 of 4".
 */
export function MediaViewer({
  items,
  index = 0,
  author,
  time,
  caption,
  tags = false,
  link,
  meta,
  onClose,
}: {
  items: ViewerMedia[];
  index?: number;
  author: { name: string; handle?: string | null; avatar?: string | null };
  /** "9 h", already formatted by the caller (server time agrees with hydration) */
  time?: string | null;
  caption?: string | null;
  /** its hashtags lead to their pages */
  tags?: boolean;
  /** where the post lives: her full page, or the original on its own server */
  link?: { href: string; label: string; external?: boolean } | null;
  /** a quiet line under the caption, e.g. "Followers only" */
  meta?: ReactNode;
  onClose: () => void;
}) {
  const count = items.length;
  const [i, setI] = useState(Math.max(0, Math.min(count - 1, index)));
  const [more, setMore] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const current = items[i];
  const go = (d: number) => setI((v) => Math.max(0, Math.min(count - 1, v + d)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((v) => Math.min(count - 1, v + 1));
      if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, onClose]);

  // the page behind stays put while this is open; focus moves into the dialog
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const alt = current?.alt?.trim() || "";
  const showAlt = alt && alt !== caption?.trim();
  const longCaption = (caption?.length ?? 0) > 160 || (caption?.split("\n").length ?? 0) > 3;

  const details = (
    <>
      <div className="flex items-center gap-3">
        <ActorAvatar src={author.avatar} name={author.name} handle={author.handle} size={36} />
        <div className="min-w-0 flex-1 leading-[1.3]">
          <p className="truncate text-[14.5px] font-semibold text-foreground">{author.name}</p>
          <p className="truncate text-[13.5px] text-muted-foreground">
            {[author.handle, time].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      {caption && (
        <p
          className={`mt-3.5 font-serif text-[17px] leading-[1.5] whitespace-pre-line break-words text-ink-2 ${
            !more && longCaption ? "max-lg:line-clamp-3" : ""
          }`}
        >
          {tags ? <TagText text={caption} leave /> : caption}
        </p>
      )}
      {caption && longCaption && !more && (
        <button type="button" onClick={() => setMore(true)} className="mt-1 text-[13.5px] font-medium text-muted-foreground hover:text-foreground lg:hidden">
          More
        </button>
      )}
      {showAlt && (
        <p className="mt-3 text-[13.5px] leading-[1.45] text-muted-foreground">
          <span className="font-medium text-ink-2">{current?.type === "video" ? "Video description." : "Image description."}</span> {alt}
        </p>
      )}
      {meta && <div className="mt-3 text-[13.5px] text-muted-foreground">{meta}</div>}
    </>
  );

  const linkOut = link ? (
    <a
      href={link.href}
      {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="inline-flex items-center gap-1 text-[13.5px] font-medium text-ink-2 underline decoration-border underline-offset-[3px] hover:text-foreground hover:decoration-foreground"
    >
      {link.label}
      {link.external && <ArrowUpRight className="size-3.5" />}
    </a>
  ) : null;

  const arrow =
    "absolute top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/90 text-foreground shadow-lg transition hover:bg-background disabled:pointer-events-none disabled:opacity-0 max-sm:hidden";

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${current?.type === "video" ? "Video" : "Photo"} from ${author.name}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#0B1427] outline-none animate-in fade-in duration-150 lg:flex-row"
      onClick={onClose}
    >
      {/* the stage: media, arrows, counter (a click on the empty stage closes) */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-3 pt-14 pb-3 sm:px-16 lg:py-8"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
      >
        <div className="absolute top-0 right-0 left-0 flex h-14 items-center justify-between px-4 lg:hidden" onClick={(e) => e.stopPropagation()}>
          <span className="text-[13.5px] font-medium tracking-[0.04em] text-white/70">{count > 1 ? `${i + 1} of ${count}` : ""}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-10 items-center justify-center rounded-full text-white/85 transition hover:bg-white/10 hover:text-white"
          >
            <X className="size-[22px]" strokeWidth={1.6} />
          </button>
        </div>
        {count > 1 && (
          <span className="absolute top-6 left-8 text-[13.5px] font-medium tracking-[0.04em] text-white/70 max-lg:hidden">
            {i + 1} of {count}
          </span>
        )}
        {count > 1 && (
          <button
            type="button"
            aria-label="Previous"
            className={`${arrow} left-4`}
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
            disabled={i === 0}
          >
            <ChevronLeft className="size-5" strokeWidth={1.8} />
          </button>
        )}
        {current == null ? null : current.type === "video" ? (
          <video
            key={current.url}
            src={current.url}
            poster={current.poster ?? undefined}
            controls
            autoPlay
            playsInline
            onClick={(e) => e.stopPropagation()}
            className="max-h-full max-w-full rounded-(--r-media) bg-black shadow-2xl"
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={current.url}
            src={current.url}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-full max-w-full rounded-(--r-media) object-contain shadow-2xl select-none"
          />
        )}
        {count > 1 && (
          <button
            type="button"
            aria-label="Next"
            className={`${arrow} right-4`}
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
            disabled={i >= count - 1}
          >
            <ChevronRight className="size-5" strokeWidth={1.8} />
          </button>
        )}
        {count > 1 && (
          <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2 gap-1.5 pb-1 sm:hidden" aria-hidden>
            {items.map((_, d) => (
              <span key={d} className={`h-1 rounded-full transition-all ${d === i ? "w-4 bg-white" : "w-1 bg-white/40"}`} />
            ))}
          </div>
        )}
      </div>

      {/* the details: a side panel on desktop, a sheet under the media on phones */}
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[42vh] shrink-0 flex-col bg-background max-lg:rounded-t-[20px] lg:max-h-none lg:w-[380px] lg:border-l lg:border-white/10"
      >
        <div className="flex items-center justify-end px-3 pt-3 max-lg:hidden">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" strokeWidth={1.6} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-4 lg:px-7 lg:pt-1">{details}</div>
        {linkOut && <div className="border-t px-5 py-3.5 lg:px-7">{linkOut}</div>}
      </aside>
    </div>
  );
}
