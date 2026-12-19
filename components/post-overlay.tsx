"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PhotoCarousel } from "@/components/photo-carousel";
import { Badge } from "@/components/ui/badge";
import { TAB_KINDS } from "@/lib/formats";
import type { Post } from "@/lib/posts";
import { relative, requestClock } from "@/lib/relative";

/**
 * The overlay half of the post flow: clicking a card in the grid or feed
 * opens here (a soft navigation to /posts/[id]) while the URL changes too —
 * browser-back closes it, direct loads and shares get the full page instead.
 * Escape closes; the backdrop closes; "open full page" is the escape hatch.
 */
export function PostOverlay({ post }: { post: Post }) {
  const router = useRouter();
  const now = requestClock();
  const close = () => router.back();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const videoRow = post.media.find((m) => m.media_type === "video");
  const poster = post.media.find((m) => m.media_type !== "video");
  const kindLabel = TAB_KINDS.find((k) => k.kind === post.kind)?.label ?? post.kind;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-label={`Post from ${post.created_at.slice(0, 10)}`}
      onClick={close}
    >
      <article
        className="mx-auto my-[6vh] flex w-[min(92vw,520px)] flex-col gap-3 border bg-background p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{relative(post.published_at ?? post.created_at, now)}</span>
          <Badge variant="outline" className="font-normal text-muted-foreground">
            {kindLabel}
          </Badge>
          {post.kind === "story" && post.expires_at && (
            <span>gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m</span>
          )}
          <button
            type="button"
            onClick={close}
            aria-label="Close overlay"
            className="ml-auto border px-2 py-0.5 text-sm leading-none hover:bg-accent"
          >
            ✕
          </button>
        </div>

        {post.kind === "story" ? (
          videoRow ? (
            <video controls autoPlay playsInline className="max-h-[70vh] w-full border bg-black object-contain" src={videoRow.path} />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={post.media[0]?.path} alt={post.media[0]?.alt_text ?? ""} className="max-h-[70vh] w-full border bg-black object-contain" />
          )
        ) : post.kind === "photo" ? (
          <PhotoCarousel postId={post.id} media={post.media} linked={false} />
        ) : videoRow ? (
          <video controls preload="metadata" className="aspect-video w-full border bg-black" src={videoRow.path} poster={poster?.path} />
        ) : null}

        {post.kind === "article" && (
          <h2 className="text-xl font-semibold leading-snug">
            <a href={post.url ?? "#"} className="underline-offset-4 hover:underline">
              {post.title ?? "Untitled"}
            </a>
          </h2>
        )}
        {post.body && <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{post.body}</p>}
        {post.kind !== "story" && post.url && (
          <a href={post.url} className="text-xs underline-offset-4 hover:underline">
            original piece ↗
          </a>
        )}
        <LinkToFullPage id={post.id} onClose={close} />
      </article>
    </div>
  );
}

function LinkToFullPage({ id, onClose }: { id: string; onClose: () => void }) {
  return (
    <a
      href={`/posts/${id}`}
      className="text-xs text-muted-foreground underline-offset-4 hover:underline"
      onClick={onClose}
    >
      open full page ↗
    </a>
  );
}
