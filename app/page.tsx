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
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { getSetting, setSetting } from "@/lib/settings";
import { TAB_KINDS, listPosts } from "@/lib/posts";
import { listFollowing, listFollowingRows, summarySince, unreadCount } from "@/lib/social";
import { config } from "@/lib/config";

export default async function Archive({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { kind } = await searchParams;
  seedIfEmpty();
  const now = requestClock();

  // (1) who published anything since your last visit → left pane
  const since = summarySince(getSetting("home_last_seen") ?? null);
  setSetting("home_last_seen", new Date().toISOString());
  const items = listFollowingRows();
  const people = listFollowing().map((p) => ({ ...p }));
  const unread = unreadCount();

  // (2) your own home → right pane
  const posts = listPosts(kind);
  const stories = listPosts("story");
  const active = kind && kind !== "all" ? kind : "all";
  const hasNew =
    since.byActor.length > 0 || since.mentions + since.replies + since.boosts > 0;

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <SplitHome
        handle={config.displayHandle}
        unread={unread}
        following={
          <>
            <FollowPanel people={people} />

            <section aria-label="Since your last visit">
              <h2 className="text-[11px] tracking-wide text-muted-foreground uppercase">
                since your last visit
              </h2>
              {!hasNew ? (
                <p className="mt-2 text-sm text-muted-foreground">nothing new &mdash; everyone&rsquo;s quiet.</p>
              ) : (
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
              )}
            </section>

            <Stream items={items} now={now} />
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
              {[
                { kind: "all", label: "All" },
                ...TAB_KINDS,
              ].map(({ kind: k, label }) => (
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
                    <PostCard post={post} now={now} />
                  </div>
                ))
              )}
            </section>

            <p className="text-[11px] text-muted-foreground">
              {active === "photo" || active === "video" ? (
                <>
                  tap a tile to open it — <Link href="/compose" className="underline-offset-4 hover:underline">add more</Link>
                </>
              ) : (
                <>
                  your home is <span className="select-all">{config.displayHandle}</span> — what the fediverse sees at your domain
                </>
              )}
            </p>
          </>
        }
      />
    </main>
  );
}
