import Link from "next/link";
import { Play } from "lucide-react";
import { VideoThumb } from "@/components/video-thumb";

type GridPost = {
  id: string;
  media: { path: string; media_type: string; mime: string; alt_text: string | null }[];
};

type Cell = {
  post: GridPost;
  /** the playable clip, or null for older sample posts whose "video" row is only an image */
  src: string | null;
  poster: { path: string; alt_text: string | null } | null;
};

/** The Videos tab: like the Photos grid but two columns — clips are 16:9
 * landscape, so two-up reads (upright ones are reels: components/reel-grid). One cell per video post (poster + play badge),
 * click through to the permalink with the player. A post without a poster
 * still gets its cell: the tile falls back to the clip's first frame. */
export function VideoGrid({ posts }: { posts: GridPost[] }) {
  const cells: Cell[] = [];
  for (const p of posts) {
    const video = p.media.find((m) => m.media_type === "video");
    if (!video) continue;
    const playable = !video.mime.startsWith("image/"); // older sample posts: poster stored as the "video" row
    const poster = p.media.find((m) => m.media_type !== "video") ?? (playable ? null : video);
    cells.push({ post: p, src: playable ? video.path : null, poster });
  }

  if (cells.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">No videos yet.</p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-(--r-media)" aria-label="Video grid">
      {cells.map(({ post, src, poster }) => (
        <Link
          key={post.id}
          href={`/posts/${post.id}`}
          className="group relative aspect-video overflow-hidden bg-muted"
          aria-label="Open video"
        >
          <VideoThumb
            src={src}
            poster={poster?.path}
            alt={poster?.alt_text}
            className="transition-transform duration-300 group-hover:scale-105"
          />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
              <Play className="ml-0.5 size-4 fill-current" />
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}
