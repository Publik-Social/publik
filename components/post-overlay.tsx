"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { ExternalLink, Lock, X } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { OverlayShell } from "@/components/overlay-shell";
import { MediaViewer, type ViewerMedia } from "@/components/media-viewer";
import { TagText } from "@/components/rich-text";
import type { Post } from "@/lib/posts";
import { postTime } from "@/lib/relative";
import { NOTE_CLASS } from "@/lib/short-note";
import { VideoEmbed } from "@/components/video-embed";
import { LinkCardView } from "@/components/link-card";
import { OwnQuoteView } from "@/components/quote-card";
import type { OwnQuote } from "@/lib/quote-card";
import { withoutCardLink, type LinkCard } from "@/lib/link-card";
import { findVideoLink } from "@/lib/video-links";

/**
 * The overlay half of the post flow: clicking a card in the grid or feed
 * opens here (a soft navigation to /posts/[id]) while the URL changes too —
 * browser-back closes it, direct loads and shares get the full page instead.
 * Escape closes; the backdrop closes; "open full page" is the escape hatch.
 */
export function PostOverlay({
  post,
  card = null,
  quote = null,
  author,
  now,
}: {
  post: Post;
  /** what the link in it leads to */
  card?: LinkCard | null;
  /** the post it quotes; `card` is then the link shown while it may not be */
  quote?: OwnQuote | null;
  author: { name: string; handle: string; avatar?: string | null };
  /** the server's request time, so SSR and hydration agree on "7m" */
  now: number;
}) {
  const router = useRouter();
  const close = useCallback(() => router.back(), [router]);

  const words = quote ? post.body : withoutCardLink(post.body, card);
  const videoRow = post.media.find((m) => m.media_type === "video");
  const poster = post.media.find((m) => m.media_type !== "video");

  // photos, videos and stories open in the media viewer; notes keep the card
  const media: ViewerMedia[] = videoRow
    ? [{ url: videoRow.path, type: "video", alt: videoRow.alt_text, poster: poster?.path }]
    : post.media.map((m) => ({ url: m.path, type: "image" as const, alt: m.alt_text }));
  if (media.length > 0 && (post.kind === "photo" || post.kind === "video" || post.kind === "story")) {
    const left = post.kind === "story" && post.expires_at ? Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 3_600_000)) : null;
    return (
      <MediaViewer
        items={media}
        author={author}
        time={postTime(post.published_at ?? post.created_at, now)}
        caption={post.body || null}
        tags
        link={post.kind === "story" ? null : { href: `/posts/${post.id}`, label: "Open full page" }}
        meta={
          post.kind === "story" ? (
            <>Story · gone in {left === 0 ? "under an hour" : `${left} h`}</>
          ) : post.visibility === "private" ? (
            <span className="inline-flex items-center gap-1">
              <Lock className="size-3" /> {post.published_at ? "Followers" : "Only you"}
            </span>
          ) : null
        }
        onClose={close}
      />
    );
  }

  return (
    <OverlayShell label={`Post from ${post.created_at.slice(0, 10)}`} onClose={close}>
        <div className="flex items-center gap-2.5 text-[13.5px] text-muted-foreground">
          <ActorAvatar src={author.avatar} name={author.name} handle={author.handle} size={36} />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[14.5px] font-semibold text-foreground">{author.name}</span>
            <span className="truncate">{author.handle}</span>
          </span>
          <span className="text-muted-foreground/60">·</span>
          <span>{postTime(post.published_at ?? post.created_at, now)}</span>
          {post.kind === "story" && post.expires_at && (
            <span>gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m</span>
          )}
          <button
            type="button"
            onClick={close}
            aria-label="Close overlay"
            className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {post.kind === "article" && (
          <h2 className="text-xl font-bold leading-snug tracking-tight">
            <a href={post.url ?? "#"} className="underline-offset-4 hover:underline">
              {post.title ?? "Untitled"}
            </a>
          </h2>
        )}
        {words && <p className={`whitespace-pre-line text-foreground ${NOTE_CLASS}`}><TagText text={words} leave /></p>}
        {quote ? <OwnQuoteView quote={quote} link={card} admin={false} /> : card && <LinkCardView card={card} />}
        {(() => {
          const video = post.media.length === 0 ? findVideoLink(post.body) : null;
          return video && <VideoEmbed video={video} />;
        })()}
        {post.kind !== "story" && post.url && (
          <a href={post.url} className="inline-flex w-fit items-center gap-1 text-[13.5px] font-medium text-highlight hover:underline">
            Original piece <ExternalLink className="size-3.5" />
          </a>
        )}
        <LinkToFullPage id={post.id} onClose={close} />
    </OverlayShell>
  );
}

function LinkToFullPage({ id, onClose }: { id: string; onClose: () => void }) {
  return (
    <a
      href={`/posts/${id}`}
      className="inline-flex w-fit items-center gap-1 border-t pt-3 text-[13.5px] text-muted-foreground hover:text-foreground"
      onClick={onClose}
    >
      Open full page <ExternalLink className="size-3.5" />
    </a>
  );
}
