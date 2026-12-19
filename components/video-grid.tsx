import Link from "next/link";
import { Play } from "lucide-react";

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
    <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-2xl" aria-label="Video grid">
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
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span className="absolute inset-0 flex items-center justify-center"><span className="flex size-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"><Play className="ml-0.5 size-4 fill-current" /></span></span>
        </Link>
      ))}
    </div>
  );
}
