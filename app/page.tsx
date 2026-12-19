import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { QuickNote } from "@/components/quick-note";
import { PostCard } from "@/components/post-card";
import { PhotoGrid } from "@/components/photo-grid";
import { VideoGrid } from "@/components/video-grid";
import { Stream } from "@/components/stream";
import { FollowPanel } from "@/components/follow-panel";
import { SplitHome } from "@/components/split-home";
import { FollowCta } from "@/components/follow-cta";
import { ThreadParticipants } from "@/components/thread-participants";
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { getSetting, setSetting } from "@/lib/settings";
import { TAB_KINDS, listPosts, listPostsPaged } from "@/lib/posts";
import { listFollowing, listStreamThreaded, listThreadParticipants, summarySince, unreadCount } from "@/lib/social";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";

export default async function Archive({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { kind } = await searchParams;
  seedIfEmpty();
  const now = requestClock();
  const authed = await isAuthed();
  const active = kind && kind !== "all" ? kind : "all";

  // --- the public archive: the brief's all-formatsPublished feed, no tool around it ---
  if (!authed) {
    const { posts, hasMore } = listPostsPaged(kind);
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-5 pt-10 pb-24">
        <header className="flex items-center justify-between border-b pb-3">
          <span className="font-semibold">publik</span>
          <span className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground select-all">{config.displayHandle}</span>
            <Link href="/login" className="border px-2 py-1 text-xs hover:bg-accent">
              log in
            </Link>
          </span>
        </header>
        <FollowCta />
        <nav className="flex flex-wrap items-center gap-1" aria-label="Format filters">
          {[{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => (
            <Button
              key={k}
              asChild
              variant={active === k ? "default" : "outline"}
              size="sm"
              className="h-7 px-3"
            >
              <Link href={k === "all" ? "/" : `/?kind=${k}`}>{label}</Link>
            </Button>
          ))}
        </nav>
        <section className="flex flex-col gap-5" aria-label="Published posts">
          {posts.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">Nothing published yet.</p>
          ) : active === "photo" ? (
            <PhotoGrid posts={posts} />
          ) : active === "video" ? (
            <VideoGrid posts={posts} />
          ) : (
            posts.map((post) => (
              <div key={post.id} id={`post-${post.id}`}>
                <PostCard post={post} now={now} />
              </div>
            ))
          )}
          {hasMore && (
            <p className="py-6 text-center text-xs text-muted-foreground">
              older posts stay in the vault — pagination comes with the cutover.
            </p>
          )}
        </section>
      </main>
    );
  }

  // --- the signed-in split: others left, yours right ---
  const since = summarySince(getSetting("home_last_seen") ?? null);
  setSetting("home_last_seen", new Date().toISOString());
  const people = listFollowing().map((p) => ({ ...p }));
  const unread = unreadCount();
  const streamRows = authed ? listStreamThreaded(config.origin, config.handle) : [];
  const participants = authed ? listThreadParticipants(config.displayHandle, config.handle) : [];
  const { posts, hasMore } = listPostsPaged(kind);
  const stories = listPosts("story");

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <SplitHome
        handle={config.displayHandle}
        unread={unread}
        authed={true}
        following={
          <>
            <FollowPanel people={people} />

            <section aria-label="Since your last visit">
              <h2 className="text-[11px] tracking-wide text-muted-foreground uppercase">
                since your last visit
              </h2>
              {(since.byActor.length > 0 || since.mentions + since.replies + since.boosts > 0) ? (
                <ul className="mt-2 flex flex-col">
                  {since.byActor.map((a) => (
                    <li
                      key={a.actorUri}
                      className="flex items-baseline justify-between border-b border-dashed py-1.5 text-sm"
                    >
                      <span>
                        <span className="font-medium">{a.name ?? a.handle}</span>{" "}
                        <span className="text-xs text-muted-foreground">{a.handle}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {a.count} new · {a.latest ? relative(a.latest, now) : ""}
                      </span>
                    </li>
                  ))}
                  {(since.mentions > 0 || since.replies > 0 || since.boosts > 0) && (
                    <li className="flex items-baseline justify-between border-b border-dashed py-1.5 text-sm">
                      <Link href="/inbox" className="underline-offset-4 hover:underline">
                        inbox catch-up
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {[since.mentions && `${since.mentions} mentions`, since.replies && `${since.replies} replies`, since.boosts && `${since.boosts} boosts`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </li>
                  )}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">nothing new &mdash; everyone&rsquo;s quiet.</p>
              )}
            </section>

            <ThreadParticipants people={participants} />

            <Stream rows={streamRows} admin={true} notFollowed={participants.map((p) => p.actorUri)} />
            {streamRows.length >= 120 && (
              <p className="text-center text-[11px] text-muted-foreground">&hellip;and older arrivals stay in the vault.</p>
            )}
          </>
        }
        own={
          <>
            <section aria-label="Publish" className="border py-2">
              <QuickNote />
            </section>

            {stories.length > 0 && (
              <nav className="flex shrink-0 gap-4 overflow-x-auto py-1" aria-label="Stories">
                {stories.map((s) => {
                  const poster = s.media.find((m) => m.media_type !== "video");
                  const hasVideo = s.media.some((m) => m.media_type === "video");
                  return (
                    <Link key={s.id} href={`/posts/${s.id}`} className="flex w-16 shrink-0 flex-col items-center gap-1">
                      {poster ? (
                        <span className="block size-14 overflow-hidden rounded-[9999px] border-2 border-foreground/70">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={poster.path} alt="" className="h-full w-full object-cover" />
                        </span>
                      ) : (
                        <span className="flex size-14 items-center justify-center rounded-[9999px] border-2 border-foreground/70 text-xs text-muted-foreground">
                          {hasVideo ? "▶" : "···"}
                        </span>
                      )}
                      <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                        {s.body || "story"}
                      </span>
                    </Link>
                  );
                })}
              </nav>
            )}

            {stories.length > 0 && <Separator />}

            <nav className="flex flex-wrap items-center gap-1" aria-label="Format filters">
              {[{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => (
                <Button
                  key={k}
                  asChild
                  variant={active === k ? "default" : "outline"}
                  size="sm"
                  className="h-7 px-3"
                >
                  <Link href={k === "all" ? "/" : `/?kind=${k}`}>{label}</Link>
                </Button>
              ))}
            </nav>

            <section className="flex flex-col gap-5" aria-label="Your archive">
              {posts.length === 0 ? (
                <p className="py-16 text-center text-sm text-muted-foreground">
                  Nothing here yet — the calm is intentional.
                </p>
              ) : active === "photo" ? (
                <PhotoGrid posts={posts} />
              ) : active === "video" ? (
                <VideoGrid posts={posts} />
              ) : (
                posts.map((post) => (
                  <div key={post.id} id={`post-${post.id}`}>
                    <PostCard post={post} now={now} admin={true} />
                  </div>
                ))
              )}
              {hasMore && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  older posts stay in the vault — pagination comes with the cutover.
                </p>
              )}
            </section>
          </>
        }
      />
    </main>
  );
}
