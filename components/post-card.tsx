import Link from "next/link";
import { ActorAvatar } from "@/components/actor-avatar";
import { PhotoCarousel } from "@/components/photo-carousel";
import { PostAdmin } from "@/components/post-admin";
import { relative } from "@/lib/relative";
import { type Post } from "@/lib/posts";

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
  const initialsSource = avatarName ?? post.id;

  return (
    <article className="flex gap-3 py-3">
      <ActorAvatar name={initialsSource} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-none">
          <span className="font-semibold text-foreground">
            {post.kind === "article" && post.url ? (
              <a href={post.url} className="underline-offset-4 hover:underline">
                {post.title ?? "Untitled"}
              </a>
            ) : (
              post.title ?? "your post"
            )}
          </span>
          <span className="text-xs text-muted-foreground">
            {relative(post.published_at ?? post.created_at, now)}
          </span>
          {post.kind === "story" && post.expires_at && (
            <span className="text-xs text-muted-foreground">
              · gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m
            </span>
          )}
        </div>

        {post.kind === "article" && post.url === null && post.title && (
          <h2 className="text-xl font-semibold leading-snug">{post.title}</h2>
        )}
        {post.body && (
          <p className="mt-1 whitespace-pre-line text-[15px] leading-[1.45] text-foreground/95">{post.body}</p>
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
                  className="aspect-video w-full border object-cover"
                />
              );
            }
            return (
              <Link
                href={`/posts/${post.id}`}
                className="group relative mt-2 block aspect-video w-full overflow-hidden border bg-muted"
                aria-label="Open video"
              >
                {poster && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={poster.path} alt={poster.alt_text ?? ""} className="h-full w-full object-cover" />
                )}
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="border bg-background/85 px-3 py-1.5 text-sm">▶ play</span>
                </span>
              </Link>
            );
          })()}
        {post.kind === "photo" && (
          <div className="mt-2">
            <PhotoCarousel postId={post.id} media={post.media} />
          </div>
        )}
        {admin && <PostAdmin post={post} />}
      </div>
    </article>
  );
}
