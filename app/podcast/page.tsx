import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { ListenButton } from "@/components/listen-button";
import { frame } from "@/components/page-frame";
import { PodcastAppButton } from "@/components/podcast-app-button";
import { RichText } from "@/components/rich-text";
import { buttonVariants } from "@/components/ui/button";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { ownEpisode } from "@/lib/episode-view";
import { isLocked } from "@/lib/follow-requests";
import { allReplies, feedUrl, getShow, listEpisodes, origin } from "@/lib/podcast";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { formatLength } from "@/lib/time-code";

export function generateMetadata(): Metadata {
  const show = getShow();
  if (!show) return {};
  const url = `${origin()}/podcast`;
  return {
    title: show.title,
    description: show.about,
    alternates: { canonical: url, types: { "application/rss+xml": [{ url: feedUrl(), title: show.title }] } },
    openGraph: { type: "website", url, title: show.title, description: show.about, images: [{ url: `${origin()}/api/media/${show.coverId}` }] },
    twitter: { card: "summary" },
  };
}

/** The show: its cover, what it's about, and every episode. Anyone can listen here without an account. */
export default async function PodcastPage() {
  const authed = await isAuthed();
  const show = getShow();
  const episodes = listEpisodes({ publicOnly: !authed });
  if (!authed && (!show || episodes.length === 0)) notFound();
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const waiting = authed ? allReplies().filter((r) => !r.answered).length : 0;
  const latest = episodes[0] && ownEpisode(episodes[0]);

  return (
    <div className="min-h-screen overflow-x-clip pb-28">
      <AppHeader
        handle={config.displayHandle}
        me={profile}
        unread={authed ? unreadCount() : 0}
        activity={authed ? unreadActivityCounts().total : 0}
        authed={authed}
        back="/"
        folio={{ section: "Podcast" }}
        action={
          authed ? (
            show ? (
              <Link href="/settings/podcast" className={buttonVariants({ variant: "secondary" })}>
                Edit show
              </Link>
            ) : undefined
          ) : (
            <a href="#follow" className={buttonVariants({ className: "max-sm:h-[34px] max-sm:px-3 max-sm:text-[14px]" })}>
              Follow {first}
            </a>
          )
        }
      />
      <main className={`${frame} pt-7 sm:pt-14`}>
        {show ? (
          <header className="flex gap-5 max-sm:flex-col sm:items-end sm:gap-9">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/media/${show.coverId}`} alt="" className="size-[168px] shrink-0 rounded-(--r-media) object-cover ring-1 ring-border sm:size-[248px]" />
            <div className="min-w-0">
              <h1 className="font-serif text-[42px] leading-[1] tracking-[-0.025em] text-balance sm:text-[60px]">{show.title}</h1>
              <p className="mt-2 text-[15px] text-muted-foreground">{show.author}</p>
              <p className="mt-3 max-w-[56ch] font-serif text-[18.5px] leading-[1.45] whitespace-pre-line text-ink-2">
                <RichText text={show.about} internal={authed} />
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {latest && <ListenButton track={latest.track} size="lg" />}
                {episodes.some((e) => e.visibility === "public") && <PodcastAppButton feed={feedUrl()} show={show.title} />}
              </div>
            </div>
          </header>
        ) : (
          <header>
            <h1 className="font-serif text-[42px] leading-[1] tracking-[-0.025em]">Your podcast</h1>
            <p className="mt-3 max-w-[52ch] font-serif text-[18.5px] leading-[1.45] text-ink-2">
              Start a new post and pick an audio file. That’s an episode. It goes to your page, your followers and podcast apps.
            </p>
            <Link href="/compose" className={buttonVariants({ size: "lg", className: "mt-5" })}>
              New episode
            </Link>
          </header>
        )}

        {authed && show && (
          <nav aria-label="Your podcast" className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-medium text-highlight">
            <Link href="/podcast/replies" className="hover:underline">
              Replies{waiting > 0 ? `, ${waiting}` : ""}
            </Link>
            <Link href="/compose?ask=1" className="hover:underline">
              Ask your listeners a question
            </Link>
            <Link href="/settings/podcast#listing" className="hover:underline">
              Get listed in Spotify and Apple
            </Link>
          </nav>
        )}

        {episodes.length > 0 && (
          <section aria-label="Episodes" className="mt-11">
            <h2 className="flex items-baseline justify-between border-b border-foreground pb-3 font-serif text-[28px] leading-none tracking-[-0.02em]">
              Episodes
              <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground">{episodes.length}</span>
            </h2>
            <ol>
              {episodes.map((post) => {
                const e = ownEpisode(post)!;
                return (
                  <li key={post.id} className="grid grid-cols-[34px_minmax(0,1fr)] gap-x-3 border-b py-5 sm:grid-cols-[56px_minmax(0,1fr)_auto] sm:items-center">
                    <span className="self-start pt-1 font-serif text-[23px] leading-none text-muted-foreground tabular-nums sm:text-[28px]">{e.number}</span>
                    <div className="min-w-0">
                      <Link href={e.href} className="font-serif text-[23px] leading-[1.15] tracking-[-0.018em] hover:underline hover:decoration-1 hover:underline-offset-4 sm:text-[26px]">
                        {e.title}
                      </Link>
                      <p className="mt-1.5 text-[14px] text-muted-foreground">
                        {[
                          new Date(post.published_at!).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
                          e.seconds ? formatLength(e.seconds) : null,
                          post.visibility === "private" ? "Followers only" : null,
                          authed && post.visibility === "public" ? `${post.episode!.downloads.toLocaleString("en-GB")} ${post.episode!.downloads === 1 ? "download" : "downloads"}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="max-sm:col-start-2 max-sm:mt-3">
                      <ListenButton track={e.track} />
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
        {!authed && (
          <div className="mx-auto max-w-(--measure)">
            <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domainOf(config.displayHandle)} approves={isLocked()} byEmail={emailOn()} />
          </div>
        )}
      </main>
    </div>
  );
}
