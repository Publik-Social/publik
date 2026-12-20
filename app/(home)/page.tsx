import Link from "next/link";
import { QuickNote } from "@/components/quick-note";
import { StoryAvatar } from "@/components/story-avatar";
import { Stream } from "@/components/stream";
import { Archive, formatTabs } from "@/components/archive";
import { myProfileHeader } from "@/lib/my-profile";
import { defaultVisibility, isPrivate } from "@/lib/privacy";
import { Lock } from "lucide-react";
import { listArticleDrafts } from "@/lib/articles";
import { FollowPanel } from "@/components/follow-panel";
import { SplitHome } from "@/components/split-home";
import { FollowCta } from "@/components/follow-cta";
import { FilterTabs } from "@/components/filter-tabs";
import { Brand, domainOf } from "@/components/app-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS, listPosts, listPostsPaged, countsByKind, firstPostAt } from "@/lib/posts";
import { isAuthed } from "@/lib/auth";
import { feedVisit } from "@/lib/visit";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { StoriesRow } from "@/components/stories-row";
import { maybeRefreshRemoteStories, remoteStoryGroups } from "@/lib/remote-stories";
import { PeopleSheet } from "@/components/people-sheet";
import { FollowForm } from "@/components/follow-form";
import { ThreadParticipants } from "@/components/thread-participants";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { listReposts } from "@/lib/reposts";
import { listFollowing, listThreadParticipants, listStreamThreaded, unreadCount } from "@/lib/social";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; stream?: string; pane?: string }>;
}) {
  const { kind, stream, pane } = await searchParams;
  seedIfEmpty();
  const now = requestClock();
  const authed = await isAuthed();
  if (authed) maybeRefreshRemoteStories();
  const active = kind && kind !== "all" ? kind : "all";
  const profile = getProfile();

  // --- the public archive: the brief's all-formatsPublished feed, no tool around it ---
  if (!authed) {
    // private profile: visitors get her header and bio, never the posts
    const hidden = isPrivate();
    const { posts, hasMore } = hidden ? { posts: [], hasMore: false } : listPostsPaged(kind, undefined, { visitor: true });
    const visitorCounts = countsByKind({ visitor: true });
    return (
      <main className="min-h-screen pb-24">
        <header className="app-blur-header border-b">
          <div className="mx-auto flex h-14 max-w-[720px] items-center justify-between px-4 sm:px-6">
            <Brand name={profile.name} domain={domainOf(config.displayHandle)} />
            <span className="flex items-center gap-1">
              <ThemeToggle />
              <Link
                href="/login"
                className="flex h-[38px] items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
              >
                Log in
              </Link>
            </span>
          </div>
        </header>

        <div className="mx-auto flex max-w-[720px] flex-col gap-4 px-4 pt-[30px] sm:px-6">
          <StoryAvatar
            visitor
            stories={[]}
            name={profile.name}
            handle={config.displayHandle}
            avatarSrc={profile.avatarUrl}
            bio={profile.bio}
            tagline={profile.tagline}
            now={now}
            stats={(({ posts, followers, following }) => ({ posts: posts ?? 0, readers: followers ?? 0, following: following ?? 0 }))(myProfileHeader())}
          />
          {hidden ? (
            <section className="surface flex flex-col items-center px-6 py-12 text-center" aria-label="Private profile">
              <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Lock className="size-5" />
              </span>
              <p className="text-sm font-semibold">This profile is private</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Follow {config.displayHandle} from your fediverse app. Once your request is accepted, the posts show up there.
              </p>
            </section>
          ) : (
            <>
              <FilterTabs items={formatTabs(active, "/", visitorCounts)} />
              <section aria-label="Published posts" className="flex flex-col gap-3">
                <Archive
                  reposts={listReposts()}
                  since={firstPostAt({ visitor: true })}
                  domain={domainOf(config.displayHandle)}
                  total={visitorCounts[active] ?? posts.length}
                  posts={posts}
                  active={active}
                  now={now}
                  hasMore={hasMore}
                  avatarName={profile.name}
                  avatarSrc={profile.avatarUrl}
                  empty="Nothing published yet."
                />
              </section>
            </>
          )}
          <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domainOf(config.displayHandle)} />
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
  const ownCounts = countsByKind();
  // "9 new" in the Following head: top-level posts from people she follows since her last visit
  const sinceMs = since ? Date.parse(since) : NaN;
  const followedSet = new Set(followed);
  const newCount = Number.isFinite(sinceMs)
    ? streamRows.filter((r) => r.depth === 0 && followedSet.has(r.item.actor_uri) && r.item.occurred_at != null && Date.parse(r.item.occurred_at) > sinceMs).length
    : 0;

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <SplitHome
        handle={config.displayHandle}
        me={profile}
        unread={unread}
        activity={activityCounts.total}
        authed={true}
        initialPane={pane === "own" || (kind && kind !== "all") ? "own" : "following"}
        followingMeta={
          <>
            {/* keyed: a server element passed as a client prop trips React 19's dev key check otherwise */}
            <PeopleSheet key="people" count={followed.length} label={`${followed.length} ${followed.length === 1 ? "person" : "people"}`}>
              <FollowPanel people={people} />
              <ThreadParticipants people={participants} />
            </PeopleSheet>
            {newCount > 0 && ` · ${newCount} new`}
          </>
        }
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
            <FollowForm shortcut />
            {people.length === 0 && (
              <p className="-mt-1 px-1 text-[13px] text-muted-foreground">
                Nobody yet. Follow people by their address; their posts arrive here once they accept.
              </p>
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
              showFilters={false}
              endline={{
                title: "You\u2019re up to date. Go read something long.",
                text: `New posts from the ${followed.length} ${followed.length === 1 ? "person" : "people"} you follow will land here.`,
              }}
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
              bio={profile.bio}
              tagline={profile.tagline}
              now={now}
              stats={(({ posts, followers, following }) => ({ posts: posts ?? 0, readers: followers ?? 0, following: following ?? 0 }))(myProfileHeader())}
            />

            <section aria-label="Publish" className="mt-1 rounded-(--r-panel) border bg-card py-2.5 pr-2.5 pl-3 max-sm:pl-4">
              <QuickNote followersOnly={isPrivate()} defaultAudience={defaultVisibility()} drafts={listArticleDrafts().length} me={profile} />
            </section>


            <FilterTabs items={formatTabs(active, "/", ownCounts)} />

            <section aria-label="Your archive" className="flex flex-col gap-3">
              <Archive
                reposts={listReposts()}
                since={firstPostAt()}
                domain={domainOf(config.displayHandle)}
                total={ownCounts[active] ?? posts.length}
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

