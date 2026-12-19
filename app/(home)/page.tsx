import Link from "next/link";
import { QuickNote } from "@/components/quick-note";
import { PostCard } from "@/components/post-card";
import { StoryAvatar } from "@/components/story-avatar";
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
import { StoriesRow } from "@/components/stories-row";
import { maybeRefreshRemoteStories, remoteStoryGroups } from "@/lib/remote-stories";
import { PeopleSheet } from "@/components/people-sheet";
import { ThreadParticipants } from "@/components/thread-participants";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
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

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; stream?: string }>;
}) {
  const { kind, stream } = await searchParams;
  seedIfEmpty();
  const now = requestClock();
  const authed = await isAuthed();
  if (authed) maybeRefreshRemoteStories();
  const active = kind && kind !== "all" ? kind : "all";
  const profile = getProfile();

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
                <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={84} />
              </div>
              <h1 className="text-xl font-bold tracking-tight">{profile.name}</h1>
              <p className="text-sm text-muted-foreground select-all">{config.displayHandle}</p>
              {profile.bio && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{profile.bio}</p>}
            </div>
          </section>

          <FollowCta handle={config.displayHandle} />
          <FilterTabs items={formatTabs(active)} />
          <section aria-label="Published posts" className="flex flex-col gap-3">
            <Archive
              posts={posts}
              active={active}
              now={now}
              hasMore={hasMore}
              avatarName={profile.name}
              avatarSrc={profile.avatarUrl}
              empty="Nothing published yet."
            />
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
            <StoriesRow
              now={now}
              groups={remoteStoryGroups().map((g) => ({
                actorUri: g.actorUri,
                name: g.name,
                handle: g.handle,
                avatar: g.avatar,
                stories: g.stories.map((st) => ({
                  id: st.id,
                  body: st.body,
                  published_at: st.published_at,
                  expires_at: st.expires_at,
                  media: st.media.map((m) => ({ path: m.url, media_type: m.media_type, alt_text: m.alt_text })),
                })),
              }))}
            />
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
            <StoryAvatar
              stories={stories
                .map((st) => ({
                  id: st.id,
                  body: st.body,
                  // older rows were saved without published_at
                  published_at: st.published_at ?? st.created_at,
                  expires_at: st.expires_at,
                  media: st.media.map((m) => ({ path: m.path, media_type: m.media_type, alt_text: m.alt_text })),
                }))
                .sort((x, y) => x.published_at.localeCompare(y.published_at))}
              name={profile.name}
              handle={config.displayHandle}
              avatarSrc={profile.avatarUrl}
              now={now}
            />

            <section aria-label="Publish" className="surface p-4">
              <QuickNote name={profile.name} avatarSrc={profile.avatarUrl} />
            </section>


            <FilterTabs items={formatTabs(active)} />

            <section aria-label="Your archive" className="flex flex-col gap-3">
              <Archive
                posts={posts}
                active={active}
                now={now}
                hasMore={hasMore}
                admin={true}
                avatarName={profile.name}
                avatarSrc={profile.avatarUrl}
                empty="Nothing here yet — the calm is intentional."
              />
            </section>
          </>
        }
      />
    </main>
  );
}
