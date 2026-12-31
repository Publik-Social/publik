"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { ReelPlayer, type Reel } from "@/components/reel-player";
import { VideoThumb } from "@/components/video-thumb";

/**
 * The Reels tab on her own page: upright tiles that open the player. Older
 * ones come in as you scroll, here and in the player alike. Each tile is a
 * plain link to the post, so opening one in a new tab still works.
 */
export function ReelGrid({
  first,
  next: firstNext,
  author,
}: {
  first: Reel[];
  /** where the next page starts; null when these are all */
  next: string | null;
  author: { name: string; handle?: string | null; avatar?: string | null };
}) {
  const [older, setOlder] = useState<Reel[]>([]);
  const [next, setNext] = useState(firstNext);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const loading = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const reels = [...first, ...older.filter((r) => !first.some((f) => f.id === r.id))];

  const load = useCallback(async () => {
    if (!next || loading.current) return;
    loading.current = true;
    setFailed(false);
    try {
      const res = await fetch(`/api/reels?before=${encodeURIComponent(next)}`);
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as { reels: Reel[]; next: string | null };
      setOlder((o) => [...o, ...page.reels]);
      setNext(page.next);
    } catch {
      setFailed(true);
    } finally {
      loading.current = false;
    }
  }, [next]);

  useEffect(() => {
    const el = end.current;
    if (!el || !next || failed) return;
    const seen = new IntersectionObserver((entries) => entries[0].isIntersecting && void load(), { rootMargin: "800px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [load, next, failed]);

  return (
    <>
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-(--r-media) sm:grid-cols-4" role="group" aria-label="Reels">
        {reels.map((reel, i) => (
          <a
            key={reel.id}
            href={reel.link?.href}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              setOpen(i);
            }}
            className="group relative aspect-[9/16] overflow-hidden bg-muted"
            aria-label={reel.caption ? `Play reel: ${reel.caption.slice(0, 80)}` : "Play reel"}
          >
            <NearThumb reel={reel} />
            <ReelMark />
          </a>
        ))}
      </div>
      <div ref={end} />
      {failed && (
        <button type="button" onClick={() => void load()} className="mx-auto mt-3 rounded-lg bg-muted px-4 py-2.5 text-[14.5px] font-medium hover:bg-tile">
          Couldn&rsquo;t get older reels. Try again
        </button>
      )}
      {open != null && (
        <ReelPlayer reels={reels} start={open} author={author} more={next != null && !failed} onNearEnd={load} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

/** The small play sign in a reel's corner. */
export function ReelMark() {
  return (
    <span className="absolute right-1.5 bottom-1.5 flex size-7 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
      <Play className="ml-0.5 size-3 fill-current" />
    </span>
  );
}

/** A tile's picture, there only near the screen: imported reels have no still, and phones play few clips at once. */
function NearThumb({ reel }: { reel: Reel }) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { rootMargin: "400px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <span ref={box} className="absolute inset-0">
      {near && <VideoThumb src={reel.src} poster={reel.poster} alt={reel.alt} className="transition-transform duration-300 group-hover:scale-105" />}
    </span>
  );
}
