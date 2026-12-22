import Link from "next/link";
import { redirect } from "next/navigation";
import { EpisodeReplies } from "@/components/episode-replies";
import { FilterTabs } from "@/components/filter-tabs";
import { ManageShell } from "@/components/manage-shell";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { ownEpisode } from "@/lib/episode-view";
import { allReplies, listEpisodes } from "@/lib/podcast";
import type { Track } from "@/lib/player";
import { requestClock } from "@/lib/relative";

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
    <ManageShell
      current="podcast"
      heading="Replies"
      back="/manage/podcast"
      action={
        <Link href="/compose?ask=1" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          Ask a question
        </Link>
      }
    >
      <div>
        <FilterTabs
          label="Which replies"
          items={[
            { href: "/manage/podcast/replies", label: "All", active: !keptOnly },
            { href: "/manage/podcast/replies?show=kept", label: kept.length ? `Kept, ${kept.length}` : "Kept", active: keptOnly },
          ]}
        />
        <p className="pt-5 pb-4 text-sm text-muted-foreground">
          Keep a reply to answer it in an episode. When you publish that episode, you tick the ones you answered, and each person is told where to listen.
        </p>
        {replies.length > 0 ? (
          <EpisodeReplies replies={replies} trackOf={(r) => (r.about && tracks.get(r.about.href)) ?? null} now={requestClock()} tools />
        ) : (
          <p className="border-t py-6 text-sm text-muted-foreground">{keptOnly ? "You haven’t kept any replies." : "Nobody has replied yet."}</p>
        )}
      </div>
    </ManageShell>
  );
}
