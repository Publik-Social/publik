import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PhotoCarousel } from "@/components/photo-carousel";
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
      <span className="ml-auto">open ↗</span>
    </div>
  );
}

export function PostCard({ post, now }: { post: Post; now: number }) {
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
        {post.kind === "video" && post.media.length > 0 && (
          <figure className="overflow-hidden border">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.media[0].path} alt={post.media[0].alt_text ?? ""} className="aspect-video w-full object-cover" />
            {post.media[0].alt_text && (
              <figcaption className="px-3 py-2 text-xs text-muted-foreground">{post.media[0].alt_text}</figcaption>
            )}
          </figure>
        )}
        {isPhoto && <PhotoCarousel postId={post.id} media={post.media} />}
      </CardContent>
    </Card>
  );
}
