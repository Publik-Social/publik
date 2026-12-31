"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { MediaViewer } from "@/components/media-viewer";

type Item = { url: string; type: "image" | "video" | "audio"; alt?: string | null; width?: number | null; height?: number | null };

/** Photos, clips and sound in a direct message. A photo opens large, like everywhere else. */
export function MessageMedia({ items, author, caption }: { items: Item[]; author: string; caption: string | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const [broken, setBroken] = useState<string[]>([]);
  const seen = items.flatMap((m) => (m.type === "audio" ? [] : [{ ...m, type: m.type }]));
  const one = seen.length === 1;

  return (
    <div className="flex max-w-full flex-col gap-1">
      {seen.length > 0 && (
        <div className={one ? "" : "grid w-[300px] max-w-full grid-cols-2 gap-1 overflow-hidden rounded-(--r-media)"}>
          {seen.map((m, i) =>
            broken.includes(m.url) ? (
              <p key={m.url} className={`flex items-center justify-center bg-muted p-4 text-center text-[13px] text-muted-foreground ${one ? "rounded-(--r-media)" : "aspect-square"}`}>
                This {m.type === "video" ? "video" : "photo"} couldn’t load.
              </p>
            ) : m.type === "video" ? (
              <video key={m.url} src={m.url} controls playsInline preload="metadata" aria-label={m.alt || "Video"} onError={() => setBroken((b) => [...b, m.url])} className={`bg-black ${one ? "max-h-80 max-w-full rounded-(--r-media)" : "aspect-square w-full object-contain"}`} />
            ) : (
              <button key={m.url} type="button" onClick={() => setOpen(i)} aria-label={m.alt ? `Open photo: ${m.alt}` : "Open photo"} className={`block overflow-hidden ${one ? "max-w-full rounded-(--r-media)" : seen.length === 3 && i === 0 ? "col-span-2 aspect-[2/1]" : "aspect-square"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={m.url}
                  alt={m.alt ?? ""}
                  width={(one && m.width) || undefined}
                  height={(one && m.height) || undefined}
                  onError={() => setBroken((b) => [...b, m.url])}
                  className={one ? "h-auto max-h-80 w-auto max-w-full" : "size-full object-cover"}
                />
              </button>
            ),
          )}
        </div>
      )}
      {items
        .filter((m) => m.type === "audio")
        .map((m) => (
          <audio key={m.url} src={m.url} controls preload="metadata" aria-label={m.alt || "Sound"} className="w-[280px] max-w-full" />
        ))}
      {/* out of the conversation: that sits under the page's header, and would keep the viewer there too */}
      {open != null &&
        createPortal(
          <MediaViewer items={seen} index={open} author={{ name: author }} caption={caption} meta="Private message" onClose={() => setOpen(null)} />,
          document.body,
        )}
    </div>
  );
}
