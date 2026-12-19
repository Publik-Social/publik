"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";

type LightboxMedia = { url: string; type: "image" | "video"; mime?: string; alt: string };

/**
 * Instagram-style media lightbox (Anna, 2026-12-19): clicking an image or a
 * video anywhere in the stream opens the media full-screen over the page —
 * large, carousel through the post's media, caption in the gutter, close via
 * ✕ / backdrop / Esc. "view post" hands off to the permalink.
 */
export function MediaLightbox({
  items,
  index,
  caption,
  objectUri,
  onClose,
}: {
  items: LightboxMedia[];
  index: number;
  caption?: string | null;
  objectUri?: string | null;
  onClose: () => void;
}) {
  const [i, setI] = useState(index);
  const count = items.length;
  const current = items[Math.max(0, Math.min(count - 1, i))];
  const isVideo =
    current != null &&
    (current.type === "video" ||
      current.mime?.startsWith("video/") ||
      /\.(mp4|webm|mov)(\?|$)/.test(current.url));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((v) => Math.min(count - 1, v + 1));
      if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, onClose]);

  // lock page scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const go = (d: number) => setI((v) => Math.max(0, Math.min(count - 1, v + d)));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div className="flex items-center justify-between px-4 py-3 text-xs text-white/70" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20">
          <X className="size-5" />
        </button>
        <span className="text-[13px] font-medium text-white/80">
          {count > 1 ? `${i + 1} / ${count}` : ""}
        </span>
        {objectUri && /^https?:\/\//.test(objectUri) ? (
          <a
            href={objectUri}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-[13px] font-medium text-white backdrop-blur hover:bg-white/20"
          >
            Open original <ExternalLink className="size-3.5" />
          </a>
        ) : objectUri ? (
          <Link href={objectUri} className="flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-[13px] font-medium text-white backdrop-blur hover:bg-white/20">
            View post <ExternalLink className="size-3.5" />
          </Link>
        ) : null}
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-2"
        onClick={(e) => e.stopPropagation()}
      >
        {count > 1 && (
          <button
            type="button"
            aria-label="Previous"
            className="absolute left-3 z-10 flex size-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20 disabled:opacity-0"
            onClick={() => go(i - 1)}
            disabled={i === 0}
          >
            <ChevronLeft className="size-6" />
          </button>
        )}
        {current == null ? null : isVideo ? (
          <video
            key={current.url}
            src={current.url}
            controls
            autoPlay
            playsInline
            className="max-h-[80vh] max-w-full rounded-xl"
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={current.url}
            src={current.url}
            alt={current.alt ?? ""}
            className="max-h-[80vh] max-w-full select-none rounded-xl object-contain"
          />
        )}
        {count > 1 && (
          <button
            type="button"
            aria-label="Next"
            className="absolute right-3 z-10 flex size-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20 disabled:opacity-0"
            onClick={() => go(i + 1)}
            disabled={i >= count - 1}
          >
            <ChevronRight className="size-6" />
          </button>
        )}
      </div>

      <div className="px-4 pb-4" onClick={(e) => e.stopPropagation()}>
        <p className="mx-auto max-w-xl whitespace-pre-line text-sm leading-relaxed text-white/85">
          {caption ?? current?.alt ?? ""}
        </p>
        {count > 1 && (
          <div className="mt-3 flex justify-center gap-1.5">
            {items.map((_, di) => (
              <button
                key={di}
                type="button"
                aria-label={`Media ${di + 1}`}
                onClick={() => setI(di)}
                className={`h-1.5 rounded-full transition-all ${di === i ? "w-5 bg-white" : "w-1.5 bg-white/35"}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Dots-only strip for grouped lightbox re-use. */
export function LightboxFragment({ children }: { children: React.ReactNode }) {
  return <Fragment>{children}</Fragment>;
}
