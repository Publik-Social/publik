import Link from "next/link";
import { Play, Plus } from "lucide-react";
import { QuickNote } from "@/components/quick-note";
import { PostCard } from "@/components/post-card";
import { PhotoGrid } from "@/components/photo-grid";
import { VideoGrid } from "@/components/video-grid";
import { Stream } from "@/components/stream";
import { FollowPanel } from "@/components/follow-panel";
import { SplitHome } from "@/components/split-home";
import { FollowCta } from "@/components/follow-cta";
import { FilterTabs } from "@/components/filter-tabs";
import { ActorAvatar } from "@/components/actor-avatar";
import { Brand } from "@/components/app-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS, listPosts, listPostsPaged, type Post } from "@/lib/posts";
import { isAuthed } from "@/lib/auth";
import { feedVisit } from "@/lib/visit";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { ActivityStrip } from "@/components/activity-strip";
import { PeopleSheet } from "@/components/people-sheet";
import { ThreadParticipants } from "@/components/thread-participants";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { listFollowing, listThreadParticipants, listStreamThreaded, unreadCount } from "@/lib/social";

function formatTabs(active: string) {
  return [{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => ({
    href: k === "all" ? "/" : `/?kind=${k}`,
    label,
    active: active === k,
  }));
}

/** The archive body shared by the public page and the signed-in "Profile" pane. */
function Archive({
  posts,
  active,
  now,
  hasMore,
  admin = false,
  empty,
}: {
  posts: Post[];
  active: string;
  now: number;
  hasMore: boolean;
  admin?: boolean;
  empty: string;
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
              <PostCard post={post} now={now} admin={admin} avatarName={config.actorName ?? config.handle} />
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

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; stream?: string }>;
}) {
  const { kind, stream } = await searchParams;
  seedIfEmpty();
  const now = requestClock();
  const authed = await isAuthed();
  const active = kind && kind !== "all" ? kind : "all";

  // --- the public archive: the brief's all-formatsPublished feed, no tool around it ---
  if (!authed) {
    const { posts, hasMore } = listPostsPaged(kind);
    return (
      <main className="min-h-screen pb-24">
        <header className="app-blur-header border-b">
          <div className="mx-auto flex h-14 max-w-[600px] items-center justify-between px-4">
            <Brand />
            <span className="flex items-center gap-1">
              <ThemeToggle />
              <Link
                href="/login"
                className="flex h-9 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition hover:opacity-90"
              >
                Log in
              </Link>
            </span>
          </div>
        </header>

        <div className="mx-auto flex max-w-[600px] flex-col gap-4 px-3 pt-4 sm:px-4">
          <section className="surface overflow-hidden" aria-label="Profile">
            <div className="brand-mark h-28 opacity-90 sm:h-36" />
            <div className="px-4 pb-4">
              <div className="relative -mt-10 mb-2 w-fit rounded-full bg-card ring-4 ring-card">
                <ActorAvatar name={config.actorName} handle={config.displayHandle} size={84} />
              </div>
              <h1 className="text-xl font-bold tracking-tight">{config.actorName ?? config.handle}</h1>
              <p className="text-sm text-muted-foreground select-all">{config.displayHandle}</p>
            </div>
          </section>

          <FollowCta handle={config.displayHandle} />
          <FilterTabs items={formatTabs(active)} />
          <section aria-label="Published posts" className="flex flex-col gap-3">
            <Archive posts={posts} active={active} now={now} hasMore={hasMore} empty="Nothing published yet." />
          </section>
        </div>
      </main>
    );
  }

  // --- the signed-in split: others left, yours right ---
  const since = feedVisit();
  const people = listFollowing().map((p) => ({ ...p }));
  const followed = people.filter((p) => p.state === "accepted").map((p) => p.actor_uri);
  const unread = unreadCount();
  const activityCounts = unreadActivityCounts();
  const streamRows = listStreamThreaded(new Set(followed));
  const participants = listThreadParticipants(config.displayHandle, config.handle).map((p) => ({ ...p }));
  const streamFilter = stream && TAB_KINDS.some((t) => t.kind === stream) ? stream : "all";
  const { posts, hasMore } = listPostsPaged(kind);
  const stories = listPosts("story");

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <SplitHome
        handle={config.displayHandle}
        unread={unread}
        activity={activityCounts.total}
        authed={true}
        initialPane={kind && kind !== "all" ? "own" : "following"}
        following={
          <>
            <ActivityStrip counts={activityCounts} />

            {people.length === 0 && (
              <section className="surface flex flex-col gap-2 p-4" aria-label="Follow someone">
                <h2 className="text-[15px] font-semibold">Fill your feed</h2>
                <p className="text-sm text-muted-foreground">
                  Follow people by their fediverse handle — their posts arrive here once they accept.
                </p>
                <FollowPanel people={people} />
              </section>
            )}

            <Stream
              now={now}
              rows={streamRows}
              filter={streamFilter}
              admin={true}
              liked={likedUris()}
              boosted={boostedUris()}
              followed={followed}
              since={since}
              sinceLabel={since ? relative(since, now) : null}
              toolbar={
                people.length > 0 && (
                  // keyed: a server element passed as a client prop and rendered beside
                  // siblings trips React 19's dev key check otherwise
                  <PeopleSheet key="people" count={followed.length}>
                    <FollowPanel people={people} />
                    <ThreadParticipants people={participants} />
                  </PeopleSheet>
                )
              }
            />
            {streamRows.length >= 120 && (
              <p className="text-center text-xs text-muted-foreground">&hellip;and older arrivals stay in the vault.</p>
            )}
          </>
        }
        own={
          <>
            <section aria-label="Publish" className="surface p-4">
              <QuickNote name={config.actorName ?? config.handle} />
            </section>

            <nav className="no-scrollbar -mx-1 flex shrink-0 gap-3 overflow-x-auto px-1 py-1" aria-label="Stories">
              <Link href="/compose" className="flex w-[68px] shrink-0 flex-col items-center gap-1.5" aria-label="New story">
                <span className="flex size-[64px] items-center justify-center rounded-full border-2 border-dashed border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-primary">
                  <Plus className="size-6" strokeWidth={2} />
                </span>
                <span className="w-full truncate text-center text-[11px] text-muted-foreground">New story</span>
              </Link>
              {stories.map((s) => {
                const poster = s.media.find((m) => m.media_type !== "video");
                const hasVideo = s.media.some((m) => m.media_type === "video");
                return (
                  <Link key={s.id} href={`/posts/${s.id}`} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
                    <span className="story-ring block">
                      {poster ? (
                        <span className="block size-[59px] overflow-hidden rounded-full bg-muted">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={poster.path} alt="" className="h-full w-full object-cover" />
                        </span>
                      ) : (
                        <span className="flex size-[59px] items-center justify-center rounded-full bg-muted text-muted-foreground">
                          {hasVideo ? <Play className="ml-0.5 size-5 fill-current" /> : "···"}
                        </span>
                      )}
                    </span>
                    <span className="w-full truncate text-center text-[11px] text-foreground/80">{s.body || "Story"}</span>
                  </Link>
                );
              })}
            </nav>

            <FilterTabs items={formatTabs(active)} />

            <section aria-label="Your archive" className="flex flex-col gap-3">
              <Archive
                posts={posts}
                active={active}
                now={now}
                hasMore={hasMore}
                admin={true}
                empty="Nothing here yet — the calm is intentional."
              />
            </section>
          </>
        }
      />
    </main>
  );
}
