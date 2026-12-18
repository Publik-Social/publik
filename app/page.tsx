import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { QuickNote } from "@/components/quick-note";
import { PhotoGrid } from "@/components/photo-grid";
import { VideoGrid } from "@/components/video-grid";
import { PostCard } from "@/components/post-card";
import { Masthead } from "@/components/site-nav";
import { seedIfEmpty } from "@/db/seed";
import { requestClock, relative } from "@/lib/relative";
import { getSetting, setSetting } from "@/lib/settings";
import { KINDS, listPosts } from "@/lib/posts";
import { summarySince } from "@/lib/social";

export default async function Archive({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { kind } = await searchParams;
  seedIfEmpty();
  const now = requestClock();

  // The home flow: (1) who published anything since you were last here,
  // (2) publish right here — the archive is what the world sees below.
  const since = summarySince(getSetting("home_last_seen") ?? null);
  // …and this visit becomes the new baseline (prefetch of dynamic routes doesn't render, so hover is safe)
  setSetting("home_last_seen", new Date().toISOString());

  const posts = listPosts(kind);
  const stories = !kind || kind === "all" || kind === "story" ? listPosts("story") : [];
  const active = kind && kind !== "all" ? kind : "all";
  const hasNew =
    since.byActor.length > 0 || since.mentions + since.replies + since.boosts > 0;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-5 pt-10 pb-24">
      <Masthead active="/" />

      <section aria-label="Publish" className="border py-2">
        <QuickNote />
      </section>

      <section aria-label="Since your last visit">
        <h2 className="text-[11px] tracking-wide text-muted-foreground uppercase">
          since your last visit
        </h2>
        {!hasNew ? (
          <p className="mt-2 text-sm text-muted-foreground">nothing new &mdash; everyone&rsquo;s quiet.</p>
        ) : (
          <ul className="mt-2 flex flex-col">
            {since.byActor.map((a) => (
              <li key={a.actorUri}>
                <Link
                  href="/following"
                  className="flex items-baseline justify-between border-b border-dashed py-1.5 text-sm hover:bg-accent"
                >
                  <span>
                    <span className="font-medium">{a.name ?? a.handle}</span>{" "}
                    <span className="text-xs text-muted-foreground">{a.handle}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {a.count} new · {a.latest ? relative(a.latest, now) : ""}
                  </span>
                </Link>
              </li>
            ))}
            {(since.mentions > 0 || since.replies > 0 || since.boosts > 0) && (
              <li>
                <Link
                  href="/inbox"
                  className="flex items-baseline justify-between border-b border-dashed py-1.5 text-sm hover:bg-accent"
                >
                  <span className="underline-offset-4 hover:underline">
                    inbox catch-up
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {[since.mentions && `${since.mentions} mentions`,
                      since.replies && `${since.replies} replies`,
                      since.boosts && `${since.boosts} boosts`,
                    ].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            )}
          </ul>
        )}
      </section>

      {stories.length > 0 && active !== "story" && (
        <nav className="flex gap-4 overflow-x-auto py-1" aria-label="Stories">
          {stories.map((s) => {
            const poster = s.media.find((m) => m.media_type !== "video");
            const hasVideo = s.media.some((m) => m.media_type === "video");
            return (
              <Link key={s.id} href={`/posts/${s.id}`} className="flex w-16 flex-col items-center gap-1">
                {poster ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={poster.path}
                    alt=""
                    className="size-14 rounded-full border-2 border-foreground/70 object-cover"
                  />
                ) : (
                  <span className="flex size-14 items-center justify-center rounded-full border-2 border-foreground/70 text-xs text-muted-foreground">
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

      <nav className="flex flex-wrap items-center gap-1" aria-label="Format filters">
        {[
          { kind: "all", label: "All" },
          ...KINDS,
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

      <Separator />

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
    </main>
  );
}
