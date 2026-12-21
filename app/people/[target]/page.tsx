import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import { ProfileHeader } from "@/components/profile-header";
import { ProfileFollowButton } from "@/components/profile-follow-button";
import { Stream } from "@/components/stream";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { db } from "@/db/client";
import { getRemoteProfile } from "@/lib/remote-profile";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { requestClock } from "@/lib/relative";


/**
 * Someone's fediverse profile, in Publik's layout. Signed-in only: fetching
 * uses her signing key, and the public shouldn't be able to make her
 * server fetch arbitrary URLs.
 */
export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ target: string }>;
  searchParams: Promise<{ stream?: string }>;
}) {
  const { target } = await params;
  // a remote follow lands here signed out: come back after signing in
  if (!(await isAuthed())) redirect(`/login?next=${encodeURIComponent(`/people/${target}`)}`);
  const { stream } = await searchParams;
  const now = requestClock();
  const result = await getRemoteProfile(target);

  const header = (
    <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" />
  );

  if (!result.ok) {
    const decoded = (() => {
      try {
        return decodeURIComponent(target);
      } catch {
        return target;
      }
    })();
    return (
      <main className="min-h-screen pb-24">
        {header}
        <div className={`${frame} pt-6 sm:pt-9`}>
          <div className={`${measure} surface px-6 py-14 text-center`}>
            <p className="text-sm font-medium">
              {result.error === "unreachable" ? "Their server didn't answer" : "Profile not found"}
            </p>
            <p className="mt-1 break-all text-sm text-muted-foreground">
              {result.error === "unreachable"
                ? "It may be down or slow right now. Try again in a moment."
                : `Couldn't find anyone at ${decoded}.`}
            </p>
          </div>
        </div>
      </main>
    );
  }

  const p = result.profile;
  const follow = db.prepare("SELECT state FROM following WHERE actor_uri = ?").get(p.actorUri) as { state: string } | undefined;
  const filter = stream && ["note", "photo", "article", "video"].includes(stream) ? stream : "all";
  const encoded = encodeURIComponent(p.handle);
  // a Publik person's profile page is their own site; anyone else's lives on a server
  const home = p.url ?? p.actorUri;
  const host = (() => {
    try {
      return new URL(home).host;
    } catch {
      return null;
    }
  })();
  const externalLabel = p.publik ? `Visit ${host ?? "their site"}` : host ? `Open on ${host}` : "Open on their server";

  return (
    <main className="min-h-screen pb-24">
      {header}
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title={<span className="block min-w-0 truncate">{p.name}</span>} />
        <div className={`${measure} flex flex-col gap-4 pt-6`}>

          <ProfileHeader
            name={p.name}
            handle={p.handle}
            bio={p.bio}
            avatar={p.avatar}
            header={p.header}
            fields={p.fields}
            posts={p.posts}
            following={p.following}
            followers={p.followers}
            joined={p.joined}
            locked={p.locked}
            bot={p.bot}
            external={home}
            externalLabel={externalLabel}
            remote
            action={
              <ProfileFollowButton
                actorUri={p.actorUri}
                initial={follow?.state === "accepted" ? "accepted" : follow ? "pending" : "none"}
                locked={p.locked}
              />
            }
          />

          <Stream
            now={now}
            rows={p.rows.map((item) => ({ item, depth: 0, unknownParent: false, replyingToMine: false, rootId: item.id }))}
            filter={filter}
            liked={likedUris()}
            boosted={boostedUris()}
            filterBase={`/people/${encoded}`}
            label={`Posts by ${p.name}`}
            empty={{ title: "No public posts to show", text: "Their server shares no recent public posts. Their replies stay on their server." }}
          />
          <p className="pb-4 text-center text-[13px] text-muted-foreground">
            Recent public posts only.{" "}
            <a href={home} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              {p.publik ? `See everything on ${host ?? "their site"}` : `See everything on ${host ?? "their server"}`}
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
