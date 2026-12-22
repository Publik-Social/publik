import Link from "next/link";
import { Layers } from "lucide-react";

/**
 * The Photos tab on the archive: an Instagram-profile-style grid of the
 * images themselves (not post cards). Every post is one cell — its first
 * image, with a count badge when the post is a carousel. Click → permalink.
 */
export function PhotoGrid({
  posts,
}: {
  posts: { id: string; media: { path: string; alt_text: string | null }[] }[];
}) {
  const cells = posts.filter((p) => p.media.length > 0);
  if (cells.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        No photos yet.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-(--r-media)" aria-label="Photo grid">
      {cells.map((post) => (
        <Link
          key={post.id}
          href={`/posts/${post.id}`}
          className="group relative aspect-[4/5] overflow-hidden bg-muted"
          aria-label={post.media.length > 1 ? `Open post with ${post.media.length} images` : "Open post"}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.media[0].path}
            alt={post.media[0].alt_text ?? ""}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          {post.media.length > 1 && (
            <span className="absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm"><Layers className="size-3" />
              {post.media.length}
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}
