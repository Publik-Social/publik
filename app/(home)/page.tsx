import { ownPostIds } from "@/lib/activity";
import Link from "next/link";
import { PostBox } from "@/components/post-box";
import { podcastForComposer } from "@/lib/podcast";
import { groupOfPost, myGroups, ownGroups } from "@/lib/joined-groups";
import { firstPost, firstPostOut } from "@/lib/first-post";
import { FirstPostCard } from "@/components/first-post-card";
import { FoundCard } from "@/components/found-card";
import { foundCard } from "@/lib/found";
import { FirstSteps } from "@/components/first-steps";
import { firstSteps } from "@/lib/first-steps";
import { StoryAvatar } from "@/components/story-avatar";
import { Stream } from "@/components/stream";
import { Archive } from "@/components/archive";
import { formatTabs, sectionFor } from "@/lib/page-sections";
import { EventsTab } from "@/components/events/events-tab";
import { ProfileGroups } from "@/components/profile-groups";
import { PublicPage } from "@/components/public-page";
import { ProfilePodcast } from "@/components/profile-podcast";
import { myProfileHeader } from "@/lib/my-profile";
import { defaultVisibility } from "@/lib/privacy";
import { countArticleDrafts } from "@/lib/articles";
import { buttonVariants } from "@/components/ui/button";
import { SplitHome } from "@/components/split-home";
import { FilterTabs } from "@/components/filter-tabs";
import { domainOf } from "@/components/app-header";
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS, listPosts, listPostsPaged, countsByKind, firstPostAt } from "@/lib/posts";
import { isAuthed } from "@/lib/auth";
import { ownSupport } from "@/lib/support/config";
import { needsSetup } from "@/lib/setup";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { feedVisit } from "@/lib/visit";
import { defaultPostLanguage, readLanguages } from "@/lib/languages";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { StoriesRow } from "@/components/stories-row";
import { maybeRefreshRemoteStories, remoteStoryGroups } from "@/lib/remote-stories";
import { PeopleLink } from "@/components/people-link";
import { listFollowers } from "@/lib/followers";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { listPinned } from "@/lib/pins";
import { listReposts } from "@/lib/reposts";
import { fetchActorCards, repairSelfAuthored, withAvatars } from "@/lib/actor-cards";
import { fetchLinkCards, withLinkCards } from "@/lib/link-cards";
import { withQuotes } from "@/lib/quotes";
import { checkQuotes } from "@/lib/quote-exchange";
import { blogActor, blogRows, listBlogs } from "@/lib/blogs";
import { listFollowing, listStreamThreaded, unreadCount } from "@/lib/social";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; stream?: string; pane?: string; error?: string; first?: string }>;
}) {
  const { kind, stream, pane, error, first: justOut } = await searchParams;
  // a fresh install has no owner yet: send the first visitor to setup
  if (needsSetup()) redirect("/setup");
  seedIfEmpty();
  const now = requestClock();
  const loved = new Set(likedUris());
  const authed = await isAuthed();
  if (authed) maybeRefreshRemoteStories();
  const profile = getProfile();

  // --- the public archive: every format, published posts only, no tool around it ---
  if (!authed) return <PublicPage kind={kind} />;

  // --- the signed-in split: others left, yours right ---
  const since = feedVisit();
  const people = listFollowing().map((p) => ({ ...p }));
  const followed = people.filter((p) => p.state === "accepted").map((p) => p.actor_uri);
  const blogs = listBlogs();
  // everything whose posts are hers to see as new: people, her own groups, and blogs
  const sources = [...followed, ...ownGroups().map((g) => g.actorUri), ...blogs.map((b) => blogActor(b.id))];
  const unread = unreadCount();
  const activityCounts = unreadActivityCounts();
  const requested = people.filter((p) => p.state !== "accepted").map((p) => p.actor_uri);
  // pictures for people in the feed she doesn't follow: what's known now, the rest looked up once the page is sent
  repairSelfAuthored();
  const { rows: pictured, missing: noAvatar } = withAvatars(listStreamThreaded(new Set(sources), blogRows(), (uri) => groupOfPost(uri) != null));
  if (noAvatar.length > 0) after(() => fetchActorCards(noAvatar).then(() => undefined));
  const { rows: quoted, missing: toCheck } = withQuotes(pictured);
  if (toCheck.length > 0) after(() => checkQuotes(toCheck));
  const { rows: streamRows, missing: noCard } = withLinkCards(quoted);
  if (noCard.length > 0) after(() => fetchLinkCards(noCard));
  const readers = listFollowers();
  const streamFilter = stream && TAB_KINDS.some((t) => t.kind === stream) ? stream : "all";
  const ownCounts = countsByKind();
  const first = firstPost();
  const found = foundCard();
  const steps = firstSteps();
  const podcast = podcastForComposer();
  const firstOut = firstPostOut(justOut);
  const active = sectionFor(kind, ownCounts, true);
  const { posts, hasMore } = listPostsPaged(active);
  const ownTabs = formatTabs(active, "/", ownCounts, true);
  // Groups is always one of her tabs; on an empty page it waits until there is a group, or a post
  const showTabs = !first.empty || active !== "all" || ownTabs.length > 2 || myGroups().length > 0;
  const stories = listPosts("story");
  // "9 new" in the Feed head: top-level posts from people she follows since her last visit
  const sinceMs = since ? Date.parse(since) : NaN;
  const followedSet = new Set(sources);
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
            {/* keyed: an element passed as a client prop trips React 19's dev key check otherwise */}
            {newCount > 0 && <span className="mr-3">{newCount} new</span>}
            <PeopleLink key="people" />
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
                  style: st.style,
                  liked: loved.has(st.id),
                })),
              }))}
            />
            {/* one pane at a time: writing comes first here. Following someone new is under People, on every screen */}
            <section aria-label="Publish" className="lg:hidden">
              <PostBox box="feed" podcast={podcast} defaultAudience={defaultVisibility()} defaultLanguage={defaultPostLanguage()} myLanguages={readLanguages()} drafts={countArticleDrafts()} followers={readers.length} groups={myGroups()} first={{ ...first, empty: false }} />
            </section>
            {/* one thing at a time: the ways to start come back once she has answered */}
            {found ? <FoundCard answers={found.answers} before={found.before} /> : steps && <FirstSteps steps={steps} />}
            {steps && steps.given.length > 0 && (
              <p className="px-1 text-[13.5px] text-muted-foreground">
                You follow {new Intl.ListFormat("en-GB").format(steps.given)} from the start, so there&rsquo;s something to read.
              </p>
            )}
            {steps?.people ? null : people.length + blogs.length === 0 ? (
              <section aria-label="Find people" className="px-1">
                <p className="text-[14.5px] text-ink-2">You don&rsquo;t follow anyone yet. Posts from people, blogs and newsletters arrive here once you do.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/people?new=1" className={buttonVariants({ variant: "secondary" })}>
                    Follow someone
                  </Link>
                  <Link href="/packs" className={buttonVariants({ variant: "secondary" })}>
                    Browse starter packs
                  </Link>
                </div>
              </section>
            ) : (
              people.length < 20 && (
                <p className="-mt-1 px-1 text-[13.5px] text-muted-foreground">
                  Looking for more people?{" "}
                  <Link href="/people?new=1" className="font-medium text-highlight hover:underline">Follow someone</Link> or{" "}
                  <Link href="/packs" className="font-medium text-highlight hover:underline">browse starter packs</Link>
                </p>
              )
            )}

            {/* nobody followed and nothing here: the line above says so already */}
            {(people.length + blogs.length > 0 || streamRows.length > 0) && (
              <Stream
                groups={myGroups()}
                now={now}
                ownPosts={ownPostIds(streamRows.map((r) => r.item))}
                rows={streamRows.map((r) => ({ ...r, item: { ...r.item, replyGroup: r.item.object_uri ? groupOfPost(r.item.object_uri) : null } }))}
                filter={streamFilter}
                admin={true}
                liked={likedUris()}
                boosted={boostedUris()}
                followed={sources}
                requested={requested}
                peopleActions
                since={since}
                sinceLabel={since ? relative(since, now) : null}
                showFilters={false}
                endline={{
                  title: "You\u2019re up to date.",
                  text: `New posts from the ${[
                    (followed.length > 0 || blogs.length === 0) && `${followed.length} ${followed.length === 1 ? "person" : "people"}`,
                    blogs.length > 0 && `${blogs.length} ${blogs.length === 1 ? "blog" : "blogs"}`,
                  ]
                    .filter(Boolean)
                    .join(" and ")} you follow will land here.`,
                }}
              />
            )}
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
                  style: st.story_style,
                }))
                .sort((x, y) => x.published_at.localeCompare(y.published_at))}
              name={profile.name}
              handle={config.displayHandle}
              avatarSrc={profile.avatarUrl}
              banner={profile.headerUrl}
              bio={profile.bio}
              tagline={profile.tagline}
              now={now}
              {...ownSupport()}
              extra={
                first.empty && !profile.bio ? (
                  <Link href="/settings/page" className="text-[14.5px] font-medium text-highlight hover:underline">
                    Add a line about you
                  </Link>
                ) : undefined
              }
              // a row of zeros says nothing: it comes with the first post or follower
              stats={first.empty && readers.length === 0 ? undefined : (({ posts, followers, following }) => ({ posts: posts ?? 0, readers: followers ?? 0, following: following ?? 0 }))(myProfileHeader())}
              readers={
                <Link href="/people?tab=followers" className="hover:text-foreground">
                  <b className="mr-1 font-semibold text-foreground tabular-nums">{readers.length}</b>
                  {readers.length === 1 ? "follower" : "followers"}
                </Link>
              }
              following={
                <Link href="/people" className="hover:text-foreground">
                  <b className="mr-1 font-semibold text-foreground tabular-nums">{followed.length}</b>following
                </Link>
              }
            />

            {/* phones: the form is in the feed, but until her first post the ways to begin are here */}
            <section aria-label="Publish" className={`mt-1 ${first.empty ? "" : "max-lg:hidden"}`}>
              <PostBox box="own" podcast={podcast} defaultAudience={defaultVisibility()} defaultLanguage={defaultPostLanguage()} myLanguages={readLanguages()} drafts={countArticleDrafts()} followers={readers.length} groups={myGroups()} first={first} />
            </section>

            {firstOut && <FirstPostCard key={firstOut.id} post={firstOut} origin={config.origin.replace(/\/$/, "")} />}

            {ownTabs.length > 0 && showTabs && <FilterTabs items={ownTabs} />}

            {active === "groups" ? (
              <ProfileGroups owner now={now} joinError={error ?? null} />
            ) : active === "events" ? (
              <EventsTab owner now={now} />
            ) : active === "episode" ? (
              <ProfilePodcast owner />
            ) : (
              <section aria-label="Your archive" className="flex flex-col gap-3">
                <Archive
                  reposts={listReposts()}
                  pinned={listPinned()}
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
                  empty="What you post shows up here."
                />
              </section>
            )}
          </>
        }
      />
    </main>
  );
}
