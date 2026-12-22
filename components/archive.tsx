import { ArchiveColumns } from "@/components/archive-columns";
import { ArchiveItem } from "@/components/archive-item";
import { PhotoGrid } from "@/components/photo-grid";
import { VideoGrid } from "@/components/video-grid";
import { type Post } from "@/lib/posts";
import { RepostItem } from "@/components/repost-item";
import type { Repost } from "@/lib/reposts";

type Entry = { post: Post; repost?: undefined; at: string } | { repost: Repost; post?: undefined; at: string };

/** The archive's own tab names (the stream's filters keep "All" and "Videos"). */
const ARCHIVE_TABS: { kind: string; label: string }[] = [
  { kind: "all", label: "Everything" },
  { kind: "note", label: "Notes" },
  { kind: "photo", label: "Photos" },
  { kind: "article", label: "Essays" },
  { kind: "video", label: "Video" },
];

/** Archive filter tabs with counts; `base` is the page they link to ("/" or "/profile"). */
export function formatTabs(active: string, base = "/", counts?: Record<string, number>, opts: { groups?: boolean; owner?: boolean } = {}) {
  const tabs = ARCHIVE_TABS.map(({ kind: k, label }) => ({
    href: k === "all" ? base : `${base}?kind=${k}`,
    label,
    active: active === k,
    count: counts ? (counts[k] ?? 0) : undefined,
  }));
  // a podcast has a page of its own. Visitors see the tab once there is an
  // episode; she always does, leading to the podcast settings until then
  const withPodcast = counts?.episode
    ? [...tabs, { href: "/podcast", label: "Podcast", active: false, count: counts.episode }]
    : opts.owner
      ? [...tabs, { href: "/settings/podcast", label: "Podcast", active: false, count: undefined }]
      : tabs;
  // her groups have a page of their own too
  return opts.groups ? [...withPodcast, { href: "/groups", label: "Groups", active: false, count: undefined }] : withPodcast;
}

/** Roughly how tall a post stands in a column, for the first paint (ArchiveColumns measures the real thing). */
function guessHeight({ post, repost }: Entry): number {
  const text = post ? (post.full_article ? (post.subtitle ?? "") : post.body) : (repost.text ?? "");
  const pictures = post ? post.media.length > 0 && (!post.full_article || post.cover != null) : repost.media.length > 0;
  if (post?.episode) return 260 + (post.episode.lead === "picture" ? 420 : 0);
  return 110 + Math.min(12, Math.ceil(text.length / 55)) * 25 + (pictures ? 420 : 0);
}

/**
 * Her posts, set as a page (design round 3): the newest essay leads in
 * large type when it is the newest post, then the rest in two columns
 * between hairlines (one column on phones), closing with a quiet line. Photos and
 * Video keep their grids. Shared by the public page, /profile and the
 * signed-in Profile pane.
 */
export function Archive({
  posts,
  active,
  now,
  hasMore,
  admin = false,
  empty,
  since = null,
  domain,
  total,
  reposts = [],
  pinned = [],
}: {
  posts: Post[];
  active: string;
  now: number;
  hasMore: boolean;
  admin?: boolean;
  empty: string;
  /** the first post's date, for "That's everything since March." */
  since?: string | null;
  domain: string;
  /** all posts in this view, for "48 posts, all at loverus.se" */
  total?: number;
  /** her reposts, woven into Everything by time */
  reposts?: Repost[];
  /** her pinned posts, first on Everything (lib/pins) */
  pinned?: Post[];
  avatarName?: string;
  avatarSrc?: string | null;
}) {
  if (posts.length === 0) {
    return (
      <div className="border-b px-6 py-14 text-center">
        <p className="font-serif text-[22px] tracking-[-0.015em]">No posts yet</p>
        <p className="mt-1 text-sm text-muted-foreground">{empty}</p>
      </div>
    );
  }
  if (active === "photo" || active === "video") {
    return active === "photo" ? <PhotoGrid posts={posts} /> : <VideoGrid posts={posts} />;
  }
  // Everything shows her reposts too, at the time she reposted. With more
  // posts to come, only reposts as new as this page's oldest post fit in.
  const oldest = posts[posts.length - 1];
  const floor = hasMore ? (oldest.published_at ?? oldest.created_at) : "";
  // pinned posts lead Everything, and don't come round again by date
  const top = active === "all" ? pinned : [];
  const pinnedIds = new Set(top.map((p) => p.id));
  const entries: Entry[] = [
    ...posts.filter((p) => !pinnedIds.has(p.id)).map((p) => ({ post: p, at: p.published_at ?? p.created_at })),
    ...(active === "all" ? reposts.filter((r) => r.at >= floor).map((r) => ({ repost: r, at: r.at })) : []),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const first = entries[0];
  const isEssay = (p?: Post) => Boolean(p?.full_article && p.slug);
  // one large essay per page: a pinned one takes the place of the newest
  const pinnedLead = isEssay(top[0]) ? top[0] : null;
  const lead = !pinnedLead && isEssay(first?.post) ? first.post! : null;
  const rest = lead ? entries.slice(1) : entries;
  const pinnedRest: Entry[] = (pinnedLead ? top.slice(1) : top).map((p) => ({ post: p, at: p.published_at ?? p.created_at }));
  const month = since ? new Date(since).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }) : null;
  const count = total ?? posts.length;

  const columns = (list: Entry[], isPinned = false) =>
    list.length > 0 && (
      <ArchiveColumns
        items={list.map((entry) => ({
          key: entry.post?.id ?? entry.repost!.object_uri,
          id: entry.post ? `post-${entry.post.id}` : undefined,
          guess: guessHeight(entry),
          node: entry.post ? (
            <ArchiveItem key="post" post={entry.post} now={now} admin={admin} pinned={isPinned} />
          ) : (
            <RepostItem key="repost" repost={entry.repost!} now={now} admin={admin} />
          ),
        }))}
      />
    );

  return (
    <div className="-mt-3">
      {pinnedLead && <ArchiveItem post={pinnedLead} now={now} admin={admin} lead pinned />}
      {columns(pinnedRest, true)}
      {lead && <ArchiveItem post={lead} now={now} admin={admin} lead />}
      {columns(rest)}
      <div className="pt-[38px] text-center">
        {hasMore ? (
          <p className="font-serif text-[23px] text-ink-2 italic">Older posts stay in the archive.</p>
        ) : (
          <p className="font-serif text-[23px] text-ink-2 italic">{month ? `That’s everything since ${month}.` : "That’s everything."}</p>
        )}
        <p className="mt-1.5 text-[13.5px] text-muted-foreground">
          {count} {count === 1 ? "post" : "posts"}, all at {domain}
        </p>
      </div>
    </div>
  );
}

/**
 * The public page's colophon line (Anna, 2026-12-20): what she has
 * written, never how many people follow her. Follower counts are the
 * social-network tell, and "0 readers" is a poor first impression; the
 * real numbers stay on her signed-in page.
 */
export function writingTally(counts: Record<string, number>, since: string | null): string {
  const parts = (
    [
      ["article", "essay", "essays"],
      ["note", "note", "notes"],
      ["photo", "photo", "photos"],
      ["video", "video", "videos"],
      ["episode", "episode", "episodes"],
    ] as const
  )
    .filter(([k]) => (counts[k] ?? 0) > 0)
    .map(([k, one, many]) => `${counts[k]} ${counts[k] === 1 ? one : many}`);
  if (since) parts.push(`since ${new Date(since).getUTCFullYear()}`);
  return parts.join(" · ");
}
