"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ExternalLink, X } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { PhotoCarousel } from "@/components/photo-carousel";
import type { Post } from "@/lib/posts";
import { relative } from "@/lib/relative";

/**
 * The overlay half of the post flow: clicking a card in the grid or feed
 * opens here (a soft navigation to /posts/[id]) while the URL changes too —
 * browser-back closes it, direct loads and shares get the full page instead.
 * Escape closes; the backdrop closes; "open full page" is the escape hatch.
 */
export function PostOverlay({
  post,
  author,
  now,
}: {
  post: Post;
  author: { name: string; handle: string };
  /** the server's request time, so SSR and hydration agree on "7m" */
  now: number;
}) {
  const router = useRouter();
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

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`Post from ${post.created_at.slice(0, 10)}`}
      onClick={close}
    >
      <article
        className="mx-auto my-[6vh] flex w-[min(94vw,540px)] flex-col gap-3 rounded-3xl bg-card p-4 shadow-2xl ring-1 ring-border animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
          <ActorAvatar name={author.name} handle={author.handle} size={36} />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[14px] font-semibold text-foreground">{author.name}</span>
            <span className="truncate">{author.handle}</span>
          </span>
          <span className="text-muted-foreground/60">·</span>
          <span>{relative(post.published_at ?? post.created_at, now)}</span>
          {post.kind === "story" && post.expires_at && (
            <span>gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m</span>
          )}
          <button
            type="button"
            onClick={close}
            aria-label="Close overlay"
            className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {post.kind === "story" ? (
          videoRow ? (
            <video controls autoPlay playsInline className="max-h-[70vh] w-full rounded-2xl bg-black object-contain" src={videoRow.path} />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={post.media[0]?.path} alt={post.media[0]?.alt_text ?? ""} className="max-h-[70vh] w-full rounded-2xl bg-black object-contain" />
          )
        ) : post.kind === "photo" ? (
          <PhotoCarousel postId={post.id} media={post.media} linked={false} />
        ) : videoRow ? (
          <video controls preload="metadata" className="aspect-video w-full rounded-2xl bg-black" src={videoRow.path} poster={poster?.path} />
        ) : null}

        {post.kind === "article" && (
          <h2 className="text-xl font-bold leading-snug tracking-tight">
            <a href={post.url ?? "#"} className="underline-offset-4 hover:underline">
              {post.title ?? "Untitled"}
            </a>
          </h2>
        )}
        {post.body && <p className="whitespace-pre-line text-[15px] leading-[1.55] text-foreground">{post.body}</p>}
        {post.kind !== "story" && post.url && (
          <a href={post.url} className="inline-flex w-fit items-center gap-1 text-[13px] font-medium text-primary hover:underline dark:text-accent-foreground">
            Original piece <ExternalLink className="size-3.5" />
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
      className="inline-flex w-fit items-center gap-1 border-t pt-3 text-[13px] text-muted-foreground hover:text-foreground"
      onClick={onClose}
    >
      Open full page <ExternalLink className="size-3.5" />
    </a>
  );
}
