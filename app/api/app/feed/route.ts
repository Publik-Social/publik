import { authedRequest } from "@/lib/auth";
import { appProfile, serializePost } from "@/lib/app-json";
import { countsByKind, firstPostAt, listPostsOlder } from "@/lib/posts";
import { TAB_KINDS } from "@/lib/formats";
import { appRepost } from "@/lib/app-feed";
import { listPinned } from "@/lib/pins";
import { myProfileHeader } from "@/lib/my-profile";
import { ownSections } from "@/lib/page-sections";
import { defaultVisibility } from "@/lib/privacy";
import { listReposts } from "@/lib/reposts";
import { appActivityCount } from "@/lib/activity";
import { unreadCount } from "@/lib/social";

export const runtime = "nodejs";

/**
 * GET /api/app/feed — the signed-in archive for the native app: profile
 * header, format tallies and one page of posts (oldest-paging via `cursor`).
 * `kind` accepts "all" or a tab kind (note/photo/article/video); stories
 * live in the web's strip, not here, like the archive itself. With
 * `sections=1` reels are a kind of their own, and the counts keep them apart;
 * an app from before that has one Video list with the reels in it.
 */
export async function GET(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const url = new URL(request.url);
  const requested = url.searchParams.get("kind") ?? "all";
  const reelsApart = url.searchParams.get("sections") === "1";
  const kind = requested === "all" || TAB_KINDS.some((t) => t.kind === requested) || (reelsApart && requested === "reel") ? requested : "all";
  const cursor = url.searchParams.get("cursor") ?? undefined;
  const limitParam = Number(url.searchParams.get("limit") ?? "");
  const limit = Number.isInteger(limitParam) && limitParam > 0 && limitParam <= 100 ? limitParam : undefined;

  const { posts, hasMore, nextCursor } = listPostsOlder(kind, cursor, limit, { reelsApart });
  // Everything also shows her reposts, at the time she reposted: those between
  // this page's oldest post and the page before it
  const everything = kind === "all";
  const reposts = everything
    ? listReposts({ since: hasMore ? nextCursor : null }).filter((r) => !cursor || r.at < cursor).map(appRepost)
    : [];
  const all = countsByKind();
  const { reel = 0, ...merged } = all;
  if (reel) merged.video = (merged.video ?? 0) + reel;
  const { followers, following } = myProfileHeader();
  return Response.json({
    profile: appProfile(),
    counts: reelsApart ? all : merged,
    /** what her page has beside Everything, in its order */
    sections: ownSections(all),
    readers: followers ?? 0,
    following: following ?? 0,
    // .map(serializePost) would leak the array index into the reactions param
    posts: posts.map((post) => serializePost(post)),
    /** first on Everything (lib/pins); the app leaves them out further down */
    pinned: everything && !cursor ? listPinned().map((post) => serializePost(post)) : [],
    reposts,
    hasMore,
    nextCursor,
    /** who a new post goes to unless she picks otherwise (Settings) */
    defaultVisibility: defaultVisibility(),
    badges: { messages: unreadCount(), activity: appActivityCount() },
    /** the first post ever, for the masthead's "since 2026" (story-avatar.tsx) */
    since: firstPostAt(),
  });
}
