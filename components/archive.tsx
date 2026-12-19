import { PostCard } from "@/components/post-card";
import { PhotoGrid } from "@/components/photo-grid";
import { VideoGrid } from "@/components/video-grid";
import { TAB_KINDS, type Post } from "@/lib/posts";

/** Archive filter tabs; `base` is the page they link to ("/" or "/profile"). */
export function formatTabs(active: string, base = "/") {
  return [{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => ({
    href: k === "all" ? base : `${base}?kind=${k}`,
    label,
    active: active === k,
  }));
}

/** Her posts: shared by the public page, /profile and the signed-in "Profile" pane. */
export function Archive({
  posts,
  active,
  now,
  hasMore,
  admin = false,
  empty,
  avatarName,
  avatarSrc,
}: {
  posts: Post[];
  active: string;
  now: number;
  hasMore: boolean;
  admin?: boolean;
  empty: string;
  avatarName: string;
  avatarSrc: string | null;
}) {
  if (posts.length === 0) {
    return (
      <div className="surface px-6 py-14 text-center">
        <p className="text-sm font-medium">No posts yet</p>
        <p className="mt-1 text-sm text-muted-foreground">{empty}</p>
      </div>
    );
  }
  return (
    <>
      {active === "photo" ? (
        <PhotoGrid posts={posts} />
      ) : active === "video" ? (
        <VideoGrid posts={posts} />
      ) : (
        <div className="surface divide-y overflow-hidden">
          {posts.map((post) => (
            <div key={post.id} id={`post-${post.id}`} className="px-4">
              <PostCard post={post} now={now} admin={admin} avatarName={avatarName} avatarSrc={avatarSrc} />
            </div>
          ))}
        </div>
      )}
      {hasMore && (
        <p className="py-2 text-center text-xs text-muted-foreground">
          Older posts stay in the vault — pagination comes with the cutover.
        </p>
      )}
    </>
  );
}

