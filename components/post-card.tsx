import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { KINDS, type Post } from "@/lib/posts";

function relative(iso: string, now: number): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / (60 * 24))}d`;
}

export function PostCard({ post, now }: { post: Post; now: number }) {
  const kindLabel = KINDS.find((k) => k.kind === post.kind)?.label ?? post.kind;
  const meta = (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>{relative(post.published_at ?? new Date(post.created_at).toISOString(), now)}</span>
      <Badge variant="outline" className="font-normal text-muted-foreground">
        {kindLabel}
      </Badge>
      {post.kind === "story" && post.expires_at && (
        <span className="text-[11px]">gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m</span>
      )}
      {post.body.length > 420 && <span>{post.body.length} chars</span>}
    </div>
  );

  return (
    <Card className="py-6">
      <CardContent className="flex flex-col gap-3 px-6">
        {meta}
        {post.kind === "article" && (
          <h2 className="font-serif text-xl font-semibold leading-snug">
            {post.url ? (
              <a href={post.url} className="underline-offset-4 hover:underline">
                {post.title ?? "Untitled"}
              </a>
            ) : (
              post.title ?? "Untitled"
            )}
          </h2>
        )}
        {post.body && <p className="font-serif text-[15px] leading-relaxed text-foreground/90">{post.body}</p>}
        {post.media.length > 0 && (
          post.kind === "video" ? (
            <figure className="overflow-hidden rounded-lg border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={post.media[0].path} alt={post.media[0].alt_text ?? ""} className="aspect-video w-full object-cover" />
              {post.media[0].alt_text && <figcaption className="px-3 py-2 text-xs text-muted-foreground">{post.media[0].alt_text}</figcaption>}
            </figure>
          ) : (
            <div className={`grid gap-2 ${post.media.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {post.media.map((m) => (
                <figure key={m.id} className={post.media.length === 3 && m.position === 1 ? "col-span-2" : ""}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.path} alt={m.alt_text ?? ""} className="aspect-[8/5] w-full rounded-lg border object-cover" />
                  {m.alt_text && <figcaption className="mt-1 px-1 text-[11px] leading-snug text-muted-foreground">{m.alt_text}</figcaption>}
                </figure>
              ))}
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}
