/**
 * Reels: her clips that are taller than wide. They are ordinary video posts;
 * only their shape decides that they get the Reels tab (Anna, 2026-12-23),
 * so Video stays free for wide ones.
 */
import { listReelsBefore, type Post } from "@/lib/posts";
import { postTime } from "@/lib/relative";
import type { Reel } from "@/components/reel-player";

/** Where the next page starts: the time and id of the last reel shown (several can share a time). */
export const reelCursor = (post: Post) => `${post.published_at ?? post.created_at}|${post.id}`;

export function toReels(posts: Post[], now: number): Reel[] {
  return posts.flatMap((p) => {
    const clip = p.media.find((m) => m.media_type === "video");
    if (!clip) return [];
    const still = p.media.find((m) => m.media_type !== "video");
    return [
      {
        id: p.id,
        src: clip.path,
        poster: still?.path ?? null,
        alt: clip.alt_text ?? still?.alt_text ?? null,
        caption: p.body.trim() || null,
        time: postTime(p.published_at ?? p.created_at, now),
        link: { href: `/posts/${p.id}`, label: "Open post" },
        note: p.visibility === "private" ? (p.published_at ? "Followers only" : "Only you") : null,
      },
    ];
  });
}

/** The page after `cursor`, and where the one after that starts. Null for a cursor that isn't one. */
export function moreReels(cursor: string, { visitor, now }: { visitor: boolean; now: number }): { reels: Reel[]; next: string | null } | null {
  const [at, id] = cursor.split("|");
  if (!at || !id) return null;
  const { posts, hasMore } = listReelsBefore({ at, id }, { visitor });
  return { reels: toReels(posts, now), next: hasMore ? reelCursor(posts[posts.length - 1]) : null };
}
