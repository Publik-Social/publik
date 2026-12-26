import { ownPostIds } from "@/lib/activity";
import Link from "next/link";
import { QuickNote } from "@/components/quick-note";
import { joinedGroups } from "@/lib/joined-groups";
import { firstPost, firstPostOut } from "@/lib/first-post";
import { FirstPostCard } from "@/components/first-post-card";
import { StoryAvatar } from "@/components/story-avatar";
import { Stream } from "@/components/stream";
import { Archive, writingTally } from "@/components/archive";
import { formatTabs, sectionFor } from "@/lib/page-sections";
import { ProfileGroups } from "@/components/profile-groups";
import { ProfilePodcast } from "@/components/profile-podcast";
import { myProfileHeader } from "@/lib/my-profile";
import { defaultVisibility } from "@/lib/privacy";
import { Lock } from "lucide-react";
import { countArticleDrafts } from "@/lib/articles";
import { buttonVariants } from "@/components/ui/button";
import { FollowPanel } from "@/components/follow-panel";
import { SplitHome } from "@/components/split-home";
import { FollowCta } from "@/components/follow-cta";
import { isLocked } from "@/lib/follow-requests";
import { FilterTabs } from "@/components/filter-tabs";
import { AppHeader, domainOf } from "@/components/app-header";
import { frame } from "@/components/page-frame";
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS, listPosts, listPostsPaged, countsByKind, firstPostAt } from "@/lib/posts";
import { isAuthed } from "@/lib/auth";
import { emailOn } from "@/lib/email/config";
import { ownSupport, supportOpen } from "@/lib/support/config";
import { needsSetup } from "@/lib/setup";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { feedVisit } from "@/lib/visit";
import { defaultPostLanguage, readLanguages } from "@/lib/languages";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { StoriesRow } from "@/components/stories-row";
import { maybeRefreshRemoteStories, remoteStoryGroups } from "@/lib/remote-stories";
import { OpenPeople, PeopleSheet } from "@/components/people-sheet";
import { ReadersPanel } from "@/components/readers-panel";
import { PeopleTabs } from "@/components/people-tabs";
import { listFollowers, fillFollowerProfiles } from "@/lib/followers";
import { ThreadParticipants } from "@/components/thread-participants";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { listPinned } from "@/lib/pins";
import { listReposts } from "@/lib/reposts";
import { fetchActorCards, repairSelfAuthored, withAvatars } from "@/lib/actor-cards";
import { listFollowing, listThreadParticipants, listStreamThreaded, unreadCount } from "@/lib/social";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; stream?: string; pane?: string; follow?: string; error?: string; first?: string }>;
}) {
  const { kind, stream, pane, follow, error, first: justOut } = await searchParams;
  // a fresh install has no owner yet: send the first visitor to setup
  if (needsSetup()) redirect("/setup");
  seedIfEmpty();
  const now = requestClock();
  const loved = new Set(likedUris());
  const authed = await isAuthed();
  if (authed) maybeRefreshRemoteStories();
  const profile = getProfile();

  // --- the public archive: the brief's all-formatsPublished feed, no tool around it ---
  if (!authed) {
    const visitorCounts = countsByKind({ visitor: true });
    const active = sectionFor(kind, visitorCounts);
    const { posts, hasMore } = listPostsPaged(active, undefined, { visitor: true });
    const tabs = formatTabs(active, "/", visitorCounts);
    // nothing public, but she does post: say they are for followers rather than "nothing yet"
    const hidden = visitorCounts.all === 0 && countsByKind().all > 0;
    const firstPublic = firstPostAt({ visitor: true });
    return (
      <main className="min-h-screen pb-24">
        <AppHeader handle={config.displayHandle} me={profile} folio={{ section: domainOf(config.displayHandle) }} />

        <div className={`${frame} flex flex-col gap-4 pt-[30px] sm:pt-9`}>
          <StoryAvatar
            visitor
            stories={[]}
            name={profile.name}
            handle={config.displayHandle}
            avatarSrc={profile.avatarUrl}
            banner={profile.headerUrl}
            bio={profile.bio}
            tagline={profile.tagline}
            now={now}
            tally={writingTally(visitorCounts, firstPublic)}
            support={supportOpen()}
          />
          {tabs.length > 0 && <FilterTabs items={tabs} />}
          {active === "groups" ? (
            <ProfileGroups now={now} />
          ) : active === "episode" ? (
            <ProfilePodcast />
          ) : hidden ? (
            <section className="surface flex flex-col items-center px-6 py-12 text-center" aria-label="Posts for followers">
              <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Lock className="size-5" />
              </span>
              <p className="text-sm font-semibold">Posts here are for followers</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Follow {config.displayHandle} from your fediverse app. Once your request is accepted, the posts show up there.
              </p>
            </section>
          ) : (
            <section aria-label="Published posts" className="flex flex-col gap-3">
              <Archive
                reposts={listReposts()}
                pinned={listPinned()}
                since={firstPublic}
                domain={domainOf(config.displayHandle)}
                total={visitorCounts[active] ?? posts.length}
                posts={posts}
                active={active}
                now={now}
                hasMore={hasMore}
                avatarName={profile.name}
                avatarSrc={profile.avatarUrl}
                empty={emailOn() ? "Nothing published yet. Leave your email below and the first essay comes to you." : "Nothing published yet."}
              />
            </section>
          )}
          <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domainOf(config.displayHandle)} approves={isLocked()} byEmail={emailOn()} />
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
  const requested = people.filter((p) => p.state !== "accepted").map((p) => p.actor_uri);
  // pictures for people in the feed she doesn't follow: what's known now, the rest looked up once the page is sent
  repairSelfAuthored();
  const { rows: streamRows, missing: noAvatar } = withAvatars(listStreamThreaded(new Set(followed)));
  if (noAvatar.length > 0) after(() => fetchActorCards(noAvatar).then(() => undefined));
  const readers = listFollowers();
  // followers from before names were kept: look them up once the page is sent
  if (readers.some((r) => !r.handle)) after(() => fillFollowerProfiles());
  const participants = listThreadParticipants(config.displayHandle, config.handle).map((p) => ({ ...p }));
  const streamFilter = stream && TAB_KINDS.some((t) => t.kind === stream) ? stream : "all";
  const ownCounts = countsByKind();
  const first = firstPost();
  const firstOut = firstPostOut(justOut);
  const active = sectionFor(kind, ownCounts, true);
  const { posts, hasMore } = listPostsPaged(active);
  const ownTabs = formatTabs(active, "/", ownCounts, true);
  const stories = listPosts("story");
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
            {newCount > 0 && <span className="mr-3">{newCount} new</span>}
            <PeopleSheet key="people" main startOpen={Boolean(follow)}>
              <PeopleTabs
                main
                followingCount={followed.length}
                followersCount={readers.length}
                following={
                  <>
                    <FollowPanel people={people} error={follow} />
                    <ThreadParticipants people={participants} />
                  </>
                }
                followers={<ReadersPanel readers={readers} />}
              />
            </PeopleSheet>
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
            {/* one pane at a time: writing comes first here. Following someone new is under People, on every screen (Anna, 2026-12-26) */}
            <section aria-label="Publish" className="rounded-(--r-panel) border bg-card py-2.5 pr-2.5 pl-3 lg:hidden">
              <QuickNote feed defaultAudience={defaultVisibility()} defaultLanguage={defaultPostLanguage()} myLanguages={readLanguages()} drafts={countArticleDrafts()} me={profile} groups={joinedGroups()} first={first} />
            </section>
            {people.length === 0 ? (
              <section aria-label="Find people" className="px-1">
                <p className="text-[14.5px] text-ink-2">You don&rsquo;t follow anyone yet. Their posts arrive here once you do.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <OpenPeople className={buttonVariants({ variant: "secondary" })}>Follow someone</OpenPeople>
                  <Link href="/packs" className={buttonVariants({ variant: "secondary" })}>
                    Browse starter packs
                  </Link>
                </div>
              </section>
            ) : (
              people.length < 20 && (
                <p className="-mt-1 px-1 text-[13.5px] text-muted-foreground">
                  Looking for more people?{" "}
                  <OpenPeople className="cursor-pointer font-medium text-highlight hover:underline">Follow someone</OpenPeople> or{" "}
                  <Link href="/packs" className="font-medium text-highlight hover:underline">browse starter packs</Link>
                </p>
              )
            )}

            <Stream
              groups={joinedGroups()}
              now={now}
              ownPosts={ownPostIds(streamRows.map((r) => r.item))}
              rows={streamRows}
              filter={streamFilter}
              admin={true}
              liked={likedUris()}
              boosted={boostedUris()}
              followed={followed}
              requested={requested}
              peopleActions
              since={since}
              sinceLabel={since ? relative(since, now) : null}
              showFilters={false}
              endline={{
                title: "You\u2019re up to date.",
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
              stats={(({ posts, followers, following }) => ({ posts: posts ?? 0, readers: followers ?? 0, following: following ?? 0 }))(myProfileHeader())}
              readers={
                <PeopleSheet
                  key="readers"
                  count={readers.length}
                  triggerClassName="hover:text-foreground"
                  label={
                    <>
                      <b className="mr-1 font-semibold text-foreground tabular-nums">{readers.length}</b>
                      {readers.length === 1 ? "reader" : "readers"}
                    </>
                  }
                >
                  <PeopleTabs
                    initial="followers"
                    followingCount={followed.length}
                    followersCount={readers.length}
                    following={<FollowPanel people={people} />}
                    followers={<ReadersPanel readers={readers} />}
                  />
                </PeopleSheet>
              }
              following={
                <PeopleSheet
                  key="following"
                  count={followed.length}
                  title="Following"
                  triggerClassName="hover:text-foreground"
                  label={
                    <>
                      <b className="mr-1 font-semibold text-foreground tabular-nums">{followed.length}</b>following
                    </>
                  }
                >
                  <FollowPanel people={people} />
                </PeopleSheet>
              }
            />

            <section aria-label="Publish" className="mt-1 rounded-(--r-panel) border bg-card py-2.5 pr-2.5 pl-3 max-lg:hidden">
              <QuickNote defaultAudience={defaultVisibility()} defaultLanguage={defaultPostLanguage()} myLanguages={readLanguages()} drafts={countArticleDrafts()} me={profile} groups={joinedGroups()} first={first} />
            </section>

            {firstOut && <FirstPostCard key={firstOut.id} post={firstOut} origin={config.origin.replace(/\/$/, "")} />}

            {ownTabs.length > 0 && <FilterTabs items={ownTabs} />}

            {active === "groups" ? (
              <ProfileGroups owner now={now} joinError={error ?? null} />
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
                  empty="Nothing here yet. What you post will show up here."
                />
              </section>
            )}
          </>
        }
      />
    </main>
  );
}
