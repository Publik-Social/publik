import Link from "next/link";
import { QuickNote } from "@/components/quick-note";
import { StoryAvatar } from "@/components/story-avatar";
import { Stream } from "@/components/stream";
import { Archive, formatTabs } from "@/components/archive";
import { ProfileHeader } from "@/components/profile-header";
import { myProfileHeader } from "@/lib/my-profile";
import { isPrivate } from "@/lib/privacy";
import { FileText, Lock, PenLine } from "lucide-react";
import { listArticleDrafts } from "@/lib/articles";
import { FollowPanel } from "@/components/follow-panel";
import { SplitHome } from "@/components/split-home";
import { FollowCta } from "@/components/follow-cta";
import { FilterTabs } from "@/components/filter-tabs";
import { Brand } from "@/components/app-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS, listPosts, listPostsPaged } from "@/lib/posts";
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
    // private profile: visitors get her header and bio, never the posts
    const hidden = isPrivate();
    const { posts, hasMore } = hidden ? { posts: [], hasMore: false } : listPostsPaged(kind, undefined, { visitor: true });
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
          <ProfileHeader {...myProfileHeader()} />

          <FollowCta handle={config.displayHandle} />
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
            </>
          )}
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
              bio={profile.bio}
              now={now}
            />

            <section aria-label="Publish" className="surface px-4 py-2.5">
              <QuickNote followersOnly={isPrivate()} />
            </section>
            <WriteRow drafts={listArticleDrafts().length} />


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

/** Long form, one tap from the composer: a new article, and unfinished drafts when there are any. */
function WriteRow({ drafts }: { drafts: number }) {
  const chip =
    "flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-muted-foreground ring-1 ring-border transition-colors hover:bg-muted hover:text-foreground";
  return (
    <nav aria-label="Articles" className="-mt-1 flex flex-wrap items-center gap-2">
      <Link href="/write" className={chip}>
        <PenLine className="size-3.5" /> Write an article
      </Link>
      {drafts > 0 && (
        <Link href="/write" className={chip}>
          <FileText className="size-3.5" /> Drafts <span className="text-foreground">{drafts}</span>
        </Link>
      )}
    </nav>
  );
}
