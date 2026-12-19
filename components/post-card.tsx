import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PhotoCarousel } from "@/components/photo-carousel";
import { PostAdmin } from "@/components/post-admin";
import { relative } from "@/lib/relative";
import { KINDS, type Post } from "@/lib/posts";

function differs(post: Post, now: number) {
  const kindLabel = KINDS.find((k) => k.kind === post.kind)?.label ?? post.kind;
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>{relative(post.published_at ?? post.created_at, now)}</span>
      {post.kind !== "note" && (
        <Badge variant="outline" className="font-normal text-muted-foreground">
          {kindLabel}
        </Badge>
      )}
      {post.kind === "story" && post.expires_at && (
        <span className="text-[11px]">gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m</span>
      )}
    </div>
  );
}

export function PostCard({ post, now, admin = false }: { post: Post; now: number; admin?: boolean }) {
  const isPhoto = post.kind === "photo";

  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 px-6 py-5">
        {differs(post, now)}
        {post.kind === "article" && (
          <h2 className="text-xl font-semibold leading-snug">
            {post.url ? (
              <a href={post.url} className="underline-offset-4 hover:underline">
                {post.title ?? "Untitled"}
              </a>
            ) : (
              post.title ?? "Untitled"
            )}
          </h2>
        )}
        {post.body && <p className="text-[15px] leading-relaxed text-foreground/90">{post.body}</p>}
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
                <img src={poster!.path} alt={poster?.alt_text ?? ""} className="aspect-video w-full border object-cover" />
              );
            }
            return (
              <Link
                href={`/posts/${post.id}`}
                className="group relative block aspect-video w-full overflow-hidden border bg-muted"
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
        {isPhoto && <PhotoCarousel postId={post.id} media={post.media} />}
        {admin && <PostAdmin post={post} />}
      </CardContent>
    </Card>
  );
}
