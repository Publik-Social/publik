import { redirect } from "next/navigation";
import { AppHeader, domainOf } from "@/components/app-header";
import { Archive, writingTally } from "@/components/archive";
import { formatTabs, sectionFor } from "@/lib/page-sections";
import { FilterTabs } from "@/components/filter-tabs";
import { PageHead, frame } from "@/components/page-frame";
import { ProfileGroups } from "@/components/profile-groups";
import { ProfilePodcast } from "@/components/profile-podcast";
import { StoryAvatar } from "@/components/story-avatar";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { listPosts, listPostsPaged, countsByKind, firstPostAt } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { ownSupport } from "@/lib/support/config";
import { requestClock } from "@/lib/relative";
import { unreadCount } from "@/lib/social";
import { listPinned } from "@/lib/pins";
import { listReposts } from "@/lib/reposts";
import { unreadActivityCounts } from "@/lib/activity";

/**
 * Her page as others see it: the public page's layout (masthead, writing
 * tally, archive with reposts as quotes) on the shared frame, with her
 * story badge and settings cog. Visitors get the public home, which is the
 * same thing. Until 2026-12-20 this was a separate banner-and-handle
 * profile layout, the Twitter/Mastodon one.
 */
export default async function MyProfilePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  if (!(await isAuthed())) redirect("/");
  const { kind } = await searchParams;
  const now = requestClock();
  const profile = getProfile();
  const counts = countsByKind();
  const active = sectionFor(kind, counts, true);
  const { posts, hasMore } = listPostsPaged(active);
  const tabs = formatTabs(active, "/profile", counts, true);
  const since = firstPostAt();
  const stories = listPosts("story")
    .map((st) => ({
      id: st.id,
      body: st.body,
      // older rows were saved without published_at
      published_at: st.published_at ?? st.created_at,
      expires_at: st.expires_at,
      media: st.media.map((m) => ({ path: m.path, media_type: m.media_type, alt_text: m.alt_text })),
      style: st.story_style,
    }))
    .sort((x, y) => x.published_at.localeCompare(y.published_at));

  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={profile} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "Your page", detail: "As others see it" }} />
      <div className={`${frame} flex flex-col gap-4 pt-6 sm:pt-9`}>
          <PageHead title="Profile" aside="As others see it" className="mb-3" />
          <StoryAvatar
            stories={stories}
            name={profile.name}
            handle={config.displayHandle}
            avatarSrc={profile.avatarUrl}
            banner={profile.headerUrl}
            bio={profile.bio}
            tagline={profile.tagline}
            now={now}
            tally={writingTally(counts, since)}
            {...ownSupport()}
          />
          {tabs.length > 0 && <FilterTabs items={tabs} />}
          {active === "groups" ? (
            <ProfileGroups owner now={now} />
          ) : active === "episode" ? (
            <ProfilePodcast owner />
          ) : (
            <section aria-label="Published posts" className="flex flex-col gap-3">
              <Archive
                reposts={listReposts()}
                pinned={listPinned()}
                since={since}
                domain={domainOf(config.displayHandle)}
                total={counts[active] ?? posts.length}
                posts={posts}
                active={active}
                now={now}
                hasMore={hasMore}
                avatarName={profile.name}
                avatarSrc={profile.avatarUrl}
                empty="Nothing published yet."
              />
            </section>
          )}
      </div>
    </main>
  );
}
