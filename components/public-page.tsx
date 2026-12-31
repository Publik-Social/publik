import Link from "next/link";
import { Lock } from "lucide-react";
import { AppHeader, domainOf } from "@/components/app-header";
import { Archive, writingTally } from "@/components/archive";
import { EventsTab } from "@/components/events/events-tab";
import { FilterTabs } from "@/components/filter-tabs";
import { FollowCta } from "@/components/follow-cta";
import { frame } from "@/components/page-frame";
import { ProfileGroups } from "@/components/profile-groups";
import { ProfilePodcast } from "@/components/profile-podcast";
import { ReadersSay } from "@/components/readers-say";
import { SeriesShelf } from "@/components/series-shelf";
import { StoryAvatar } from "@/components/story-avatar";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { isLocked } from "@/lib/follow-requests";
import { formatTabs, sectionFor } from "@/lib/page-sections";
import { listPinned } from "@/lib/pins";
import { countsByKind, firstPostAt, listPostsPaged } from "@/lib/posts";
import { shownIntroductions } from "@/lib/introductions";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";
import { listReposts } from "@/lib/reposts";
import { openSeries } from "@/lib/series";
import { supportOpen } from "@/lib/support/config";

/**
 * Her page as a visitor gets it, with only what the open web may see. The
 * home page for anyone who isn't signed in, and /profile for her, so what
 * she checks there is the same page (`preview` adds a line saying so).
 */
export function PublicPage({ kind, preview = false }: { kind?: string; preview?: boolean }) {
  const now = requestClock();
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const domain = domainOf(config.displayHandle);
  const counts = countsByKind({ visitor: true });
  const active = sectionFor(kind, counts);
  const { posts, hasMore } = listPostsPaged(active, undefined, { visitor: true });
  const tabs = formatTabs(active, preview ? "/profile" : "/", counts);
  // nothing public, but she does post: say they are for followers rather than "nothing yet"
  const hidden = counts.all === 0 && countsByKind().all > 0;
  const since = firstPostAt({ visitor: true });
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={profile} folio={{ section: domain }} search={counts.all > 0} />
      {preview && (
        <div className="bg-muted text-[14px]">
          <p className={`${frame} flex items-center justify-between gap-4 py-2`}>
            This is what visitors see.
            <Link href="/?pane=own" className="-mr-2 rounded-lg p-2 font-medium underline underline-offset-[3px]">
              Close
            </Link>
          </p>
        </div>
      )}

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
          tally={writingTally(counts, since)}
          support={supportOpen()}
        />
        {tabs.length > 0 && <FilterTabs items={tabs} />}
        {active === "groups" ? (
          <ProfileGroups now={now} />
        ) : active === "events" ? (
          <EventsTab now={now} />
        ) : active === "episode" ? (
          <ProfilePodcast />
        ) : hidden ? (
          <section className="surface flex flex-col items-center px-6 py-12 text-center" aria-label="Posts for followers">
            <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Lock className="size-5" />
            </span>
            <p className="text-sm font-semibold">{first} shares with followers</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Follow below, and the posts show up in your own app{isLocked() ? ` once ${first} says yes` : ""}.
            </p>
          </section>
        ) : (
          <section aria-label="Published posts" className="flex flex-col gap-3">
            {(active === "all" || active === "article") && <SeriesShelf series={openSeries()} />}
            <Archive
              reposts={listReposts()}
              pinned={listPinned()}
              since={since}
              domain={domain}
              total={counts[active] ?? posts.length}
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
        <ReadersSay all={shownIntroductions(3)} across className="mt-6 mb-2" />
        <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domain} approves={isLocked()} byEmail={emailOn()} />
      </div>
    </main>
  );
}
