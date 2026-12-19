import Link from "next/link";
import { Clock, ExternalLink, Play } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { PhotoCarousel } from "@/components/photo-carousel";
import { PostAdmin } from "@/components/post-admin";
import { relative } from "@/lib/relative";
import { type Post } from "@/lib/posts";
import { config } from "@/lib/config";

const KIND_LABEL: Record<string, string> = {
  note: "Note",
  photo: "Photo",
  article: "Article",
  video: "Video",
  story: "Story",
};

export function PostCard({
  post,
  now,
  admin = false,
  avatarName,
}: {
  post: Post;
  now: number;
  admin?: boolean;
  avatarName?: string;
}) {
  const name = avatarName ?? config.actorName ?? config.handle;

  return (
    <article className="flex gap-3 py-3.5">
      <ActorAvatar name={name} handle={config.displayHandle} size={42} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[14px] leading-5">
          <span className="truncate font-semibold text-foreground">{name}</span>
          <span className="hidden truncate text-[13px] text-muted-foreground sm:inline">{config.displayHandle}</span>
          <span className="text-muted-foreground/60">·</span>
          <span className="text-[13px] text-muted-foreground">
            {relative(post.published_at ?? post.created_at, now)}
          </span>
          {post.kind !== "note" && KIND_LABEL[post.kind] && (
            <span className="rounded-full bg-muted px-2 py-px text-[11px] font-medium text-muted-foreground">
              {KIND_LABEL[post.kind]}
            </span>
          )}
          {post.kind === "story" && post.expires_at && (
            <span className="flex items-center gap-1 text-[12px] text-muted-foreground">
              <Clock className="size-3" />
              {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m left
            </span>
          )}
        </div>

        {post.kind === "article" && post.url === null && post.title && (
          <h2 className="mt-1 text-xl font-bold leading-snug tracking-tight">{post.title}</h2>
        )}
        {post.body && (
          <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-[1.5] text-foreground">{post.body}</p>
        )}
        {post.kind === "article" && post.url && (
          <a
            href={post.url}
            className="mt-2.5 flex items-center gap-3 rounded-2xl p-3 ring-1 ring-border transition-colors hover:bg-muted/50"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{post.title ?? "Untitled"}</span>
              <span className="block truncate text-xs text-muted-foreground">{post.url.replace(/^https?:\/\//, "")}</span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
          </a>
        )}
        {post.kind === "video" &&
          (() => {
            const videoRow = post.media.find((m) => m.media_type === "video");
            if (!videoRow) return null;
            // Spike-era seeds store the poster as an image-mime "video" row.
            const playable = !videoRow.mime.startsWith("image/");
            const poster = post.media.find((m) => m.media_type !== "video") ?? (!playable ? videoRow : undefined);
            if (!playable) {
              return (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={poster?.path ?? ""}
                  alt={poster?.alt_text ?? ""}
                  className="mt-2.5 aspect-video w-full rounded-2xl object-cover ring-1 ring-border"
                />
              );
            }
            return (
              <Link
                href={`/posts/${post.id}`}
                className="group relative mt-2.5 block aspect-video w-full overflow-hidden rounded-2xl bg-muted ring-1 ring-border"
                aria-label="Open video"
              >
                {poster && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={poster.path}
                    alt={poster.alt_text ?? ""}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                )}
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex size-14 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform group-hover:scale-105">
                    <Play className="ml-0.5 size-6 fill-current" />
                  </span>
                </span>
              </Link>
            );
          })()}
        {post.kind === "photo" && (
          <div className="mt-2.5">
            <PhotoCarousel postId={post.id} media={post.media} />
          </div>
        )}
        {admin && <PostAdmin post={post} />}
      </div>
    </article>
  );
}
