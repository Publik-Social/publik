import Link from "next/link";

type GridPost = {
  id: string;
  media: { path: string; media_type: string; mime: string; alt_text: string | null }[];
};

type Cell = { post: GridPost; poster: { path: string; alt_text: string | null } };

/** The Videos tab: like the Photos grid but two columns — clips are 16:9
 * landscape, so two-up reads. One cell per video post (poster + play badge),
 * click through to the permalink with the player. */
export function VideoGrid({ posts }: { posts: GridPost[] }) {
  const cells: Cell[] = [];
  for (const p of posts) {
    const video = p.media.find((m) => m.media_type === "video");
    if (!video) continue;
    const poster =
      p.media.find((m) => m.media_type !== "video") ??
      (video.mime.startsWith("image/") ? video : null); // spike-era seeds: poster stored as the "video" row
    if (poster) cells.push({ post: p, poster });
  }

  if (cells.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">No videos yet.</p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-[2px]" aria-label="Video grid">
      {cells.map(({ post, poster }) => (
        <Link
          key={post.id}
          href={`/posts/${post.id}`}
          className="group relative aspect-video overflow-hidden bg-muted"
          aria-label="Open video"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={poster.path}
            alt={poster.alt_text ?? ""}
            loading="lazy"
            className="h-full w-full object-cover transition-opacity group-hover:opacity-85"
          />
          <span className="absolute top-1 right-1 border bg-background/80 px-1 text-[10px] leading-4">▶</span>
        </Link>
      ))}
    </div>
  );
}
