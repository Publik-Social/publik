import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Bot, ExternalLink, Lock } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { ActorAvatar } from "@/components/actor-avatar";
import { ProfileFollowButton } from "@/components/profile-follow-button";
import { Stream } from "@/components/stream";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { db } from "@/db/client";
import { getRemoteProfile } from "@/lib/remote-profile";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { requestClock } from "@/lib/relative";

function compact(n: number): string {
  return n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
}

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
    <AppHeader handle={config.displayHandle} unread={unreadCount()} activity={unreadActivityCounts().total} authed />
  );
  const back = (
    <Link
      href="/"
      aria-label="Back home"
      className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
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
            <h1 className="min-w-0 truncate text-xl font-bold tracking-tight">{p.name}</h1>
          </div>

          <section className="surface overflow-hidden" aria-label="Profile">
            <div className="h-32 w-full bg-gradient-to-br from-primary/30 via-primary/10 to-accent sm:h-40">
              {p.header && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={p.header} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
              )}
            </div>
            <div className="px-4 pb-4">
              <div className="-mt-10 flex items-end justify-between gap-3">
                <span className="rounded-full bg-background p-1">
                  <ActorAvatar src={p.avatar} name={p.name} handle={p.handle} size={84} />
                </span>
                <ProfileFollowButton
                  actorUri={p.actorUri}
                  initial={follow?.state === "accepted" ? "accepted" : follow ? "pending" : "none"}
                  locked={p.locked}
                />
              </div>
              <div className="mt-2">
                <p className="flex items-center gap-1.5 text-[20px] font-bold leading-tight tracking-tight">
                  <span className="truncate">{p.name}</span>
                  {p.locked && <Lock className="size-4 shrink-0 text-muted-foreground" aria-label="Approves followers" />}
                  {p.bot && (
                    <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      <Bot className="size-3" /> Bot
                    </span>
                  )}
                </p>
                <p className="truncate text-[14px] text-muted-foreground">{p.handle}</p>
              </div>
              {p.bio && <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-[1.5]">{p.bio}</p>}
              {p.fields.length > 0 && (
                <dl className="mt-3 divide-y overflow-hidden rounded-xl ring-1 ring-border">
                  {p.fields.map((f, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2 text-[13px]">
                      <dt className="truncate font-medium text-muted-foreground">{f.name}</dt>
                      <dd className="break-words">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                {p.posts != null && (
                  <span>
                    <span className="font-semibold text-foreground">{compact(p.posts)}</span> posts
                  </span>
                )}
                {p.following != null && (
                  <span>
                    <span className="font-semibold text-foreground">{compact(p.following)}</span> following
                  </span>
                )}
                {p.followers != null && (
                  <span>
                    <span className="font-semibold text-foreground">{compact(p.followers)}</span> followers
                  </span>
                )}
                {p.joined && (
                  <span>
                    Joined {new Date(p.joined).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}
                  </span>
                )}
                {(p.url ?? p.actorUri) && (
                  <a
                    href={p.url ?? p.actorUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto flex items-center gap-1 hover:text-foreground"
                  >
                    Open on their server <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>
            </div>
          </section>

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
