import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { EpisodeReplies } from "@/components/episode-replies";
import { FilterTabs } from "@/components/filter-tabs";
import { frame, measure, PageHead } from "@/components/page-frame";
import { buttonVariants } from "@/components/ui/button";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { ownEpisode } from "@/lib/episode-view";
import { allReplies, listEpisodes } from "@/lib/podcast";
import type { Track } from "@/lib/player";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";
import { unreadCount } from "@/lib/social";

export const metadata = { title: "Replies to your podcast" };

/** What listeners said, across episodes, and what she kept for the next one. */
export default async function PodcastRepliesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const keptOnly = (await searchParams).show === "kept";
  const all = allReplies();
  const kept = all.filter((r) => r.kept && !r.answered);
  const replies = keptOnly ? kept : all;
  const tracks = new Map<string, Track>(listEpisodes({ publicOnly: false }).map((p) => ownEpisode(p)!).map((e) => [e.href, e.track]));
  return (
    <main className="min-h-screen pb-28">
      <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/podcast" folio={{ section: "Podcast", detail: "Replies" }} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Replies" />
        <div className={measure}>
          <FilterTabs
            label="Which replies"
            items={[
              { href: "/podcast/replies", label: "All", active: !keptOnly },
              { href: "/podcast/replies?show=kept", label: kept.length ? `Kept, ${kept.length}` : "Kept", active: keptOnly },
            ]}
          />
          <p className="pt-5 text-[14.5px] text-muted-foreground">
            Keep a reply to answer it in an episode. When you publish that episode, you tick the ones you answered, and each person is told where to listen.
          </p>
          <Link href="/compose?ask=1" className={buttonVariants({ variant: "secondary", className: "mt-3.5" })}>
            Ask your listeners a question
          </Link>
          <div className="pt-4">
            {replies.length > 0 ? (
              <EpisodeReplies replies={replies} trackOf={(r) => (r.about && tracks.get(r.about.href)) ?? null} now={requestClock()} tools />
            ) : (
              <p className="border-t py-6 text-[15px] text-muted-foreground">{keptOnly ? "You haven’t kept any replies." : "Nobody has replied yet."}</p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
