import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { FollowPanel } from "@/components/follow-panel";
import { PeopleFrame } from "@/components/people-frame";
import { ReadersPanel } from "@/components/readers-panel";
import { ThreadParticipants } from "@/components/thread-participants";
import { isAuthed } from "@/lib/auth";
import { listBlogs } from "@/lib/blogs";
import { config } from "@/lib/config";
import { fillFollowerProfiles, listFollowers } from "@/lib/followers";
import { requestClock } from "@/lib/relative";
import { listFollowing, listThreadParticipants } from "@/lib/social";

export const metadata: Metadata = { title: "People" };

/** People: who she follows, and with ?tab=followers who follows her. ?new=1 is ready to type; ?follow= says how a follow went. */
export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ tab?: string; new?: string; follow?: string; blog?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { tab, new: typing, follow, blog } = await searchParams;

  if (tab === "followers") {
    const followers = listFollowers();
    // followers from before names were kept: look them up once the page is sent
    if (followers.some((f) => !f.handle)) after(() => fillFollowerProfiles());
    return (
      <PeopleFrame tab="followers">
        <ReadersPanel readers={followers} />
      </PeopleFrame>
    );
  }

  const people = listFollowing().map((p) => ({ ...p }));
  const participants = listThreadParticipants(config.displayHandle, config.handle).map((p) => ({ ...p }));
  return (
    <PeopleFrame tab="following">
      <div>
        <FollowPanel
          people={people}
          blogs={listBlogs()}
          now={requestClock()}
          error={follow}
          justFollowed={follow === "blog" ? blog : undefined}
          typing={typing != null || (follow != null && follow !== "blog")}
        />
        <ThreadParticipants people={participants} />
      </div>
    </PeopleFrame>
  );
}
