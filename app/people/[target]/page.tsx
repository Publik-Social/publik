import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/app-header";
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
  if (!(await isAuthed())) redirect("/login");
  const { target } = await params;
  const { stream } = await searchParams;
  const now = requestClock();
  const result = await getRemoteProfile(target);

  const header = (
    <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed />
  );
  const back = (
    <Link
      href="/"
      aria-label="Back home"
      className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <ArrowLeft className="size-5" />
    </Link>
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
      <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
        {header}
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
          <div className="flex items-center gap-2">{back}</div>
          <div className="surface px-6 py-14 text-center">
            <p className="text-sm font-medium">
              {result.error === "unreachable" ? "Their server didn't answer" : "Profile not found"}
            </p>
            <p className="mt-1 break-all text-sm text-muted-foreground">
              {result.error === "unreachable"
                ? "It may be down or slow right now. Try again in a moment."
                : `Couldn't find ${decoded} on the fediverse.`}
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

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      {header}
      <div className="pane-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
          <div className="flex items-center gap-2">
            {back}
            <h1 className="min-w-0 truncate font-display text-[30px] leading-none tracking-[-0.022em]">{p.name}</h1>
          </div>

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
            external={p.url ?? p.actorUri}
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
          <p className="pb-4 text-center text-[12px] text-muted-foreground">
            Recent public posts only.{" "}
            <a href={p.url ?? p.actorUri} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              See everything on their server
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
