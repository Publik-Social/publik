import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { showEmailAction } from "@/app/actions";
import { CopyLink } from "@/components/copy-link";
import { EpisodeReplies } from "@/components/episode-replies";
import { FoldedSection } from "@/components/folded-section";
import { ManageShell } from "@/components/manage-shell";
import { OffNote } from "@/components/off-note";
import { Card, Empty, Row, Rows, Section } from "@/components/setting-parts";
import { ShowForm } from "@/components/show-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isAuthed } from "@/lib/auth";
import { ownEpisode } from "@/lib/episode-view";
import { readLanguages } from "@/lib/languages";
import type { Track } from "@/lib/player";
import { allReplies, feedUrl, getShow, listEpisodes, podcastOn } from "@/lib/podcast";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";

export const metadata: Metadata = { title: "Manage your podcast" };

const outside = "font-medium text-highlight hover:underline";
const FIRST = 5;

/** Manage > Podcast: replies to answer, the episodes, what podcast apps show, and getting listed. */
export default async function ManagePodcastPage({ searchParams }: { searchParams: Promise<{ error?: string; episodes?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { error, episodes: which } = await searchParams;
  const show = getShow();
  if (!show) redirect("/settings/features/podcast");
  const feed = feedUrl();
  const episodes = listEpisodes({ publicOnly: false });
  const listed = which === "all" ? episodes : episodes.slice(0, FIRST);
  const out = episodes.some((e) => e.visibility === "public");
  const replies = allReplies();
  const kept = replies.filter((r) => r.kept && !r.answered);
  const on = podcastOn();
  const tracks = new Map<string, Track>(episodes.map((p) => ownEpisode(p)!).map((e) => [e.href, e.track]));
  return (
    <ManageShell
      current="podcast"
      heading={show.title}
      action={
        on ? (
          <Link href="/?kind=episode&pane=own" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            See on your page
          </Link>
        ) : undefined
      }
    >
      {!on && <OffNote>The podcast is off, so it isn’t on your page. Episodes still play in podcast apps.</OffNote>}

      {kept.length > 0 && (
        <Section title="To answer in an episode">
          <EpisodeReplies replies={kept} trackOf={(r) => (r.about && tracks.get(r.about.href)) ?? null} now={requestClock()} tools />
        </Section>
      )}

      <Section title="Episodes">
        <Rows>
          {listed.map((post) => {
            const e = ownEpisode(post)!;
            const downloads = post.episode!.downloads;
            return (
              <Row
                key={post.id}
                title={
                  <Link href={e.href} className="hover:underline">
                    {e.title}
                  </Link>
                }
                help={[
                  new Date(post.published_at!).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
                  post.visibility === "private" ? "Followers" : `${downloads.toLocaleString("en-GB")} ${downloads === 1 ? "download" : "downloads"}`,
                ].join(" · ")}
              >
                <Link href={e.href} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Open<span className="sr-only"> {e.title}</span>
                </Link>
              </Row>
            );
          })}
        </Rows>
        {episodes.length === 0 && <Empty>Your podcast is ready. It shows to others from the first episode.</Empty>}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Link href="/compose" className={buttonVariants({})}>
            New episode
          </Link>
          {listed.length < episodes.length && (
            <Link href="/manage/podcast?episodes=all" scroll={false} className={buttonVariants({ variant: "ghost" })}>
              Show all {episodes.length}
            </Link>
          )}
        </div>
        <p className="pt-2.5 text-xs text-muted-foreground">Pick an audio file in a new post, and it becomes an episode.</p>
      </Section>

      <Section title="Listeners">
        <Rows>
          <Row title="Replies" help={replies.length ? "What people said about your episodes, and the ones you keep to answer." : "What people say about your episodes shows up here."}>
            <Link href="/manage/podcast/replies" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              See replies
            </Link>
          </Row>
          <Row title="Ask your listeners" help="A post with a question. You can keep the answers for an episode.">
            <Link href="/compose?ask=1" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Ask
            </Link>
          </Row>
        </Rows>
      </Section>

      <FoldedSection id="details" title="About the podcast" line="Name, cover, category and language">
        <div className="pt-4">
          <ShowForm show={show} author={getProfile().name} myLanguages={readLanguages()} />
        </div>
      </FoldedSection>

      <FoldedSection id="listing" title="Spotify and Apple Podcasts" line="How to get listed. You do it once" open={error === "email" || Boolean(show.email)}>
        <p className="pt-4 text-sm text-ink-2">Podcast apps read your show from this address. Followers-only episodes never appear in it.</p>
        <Card className="mt-3 flex items-center gap-3 py-3">
          <span className="min-w-0 flex-1 font-mono text-[13px] break-all select-all">{feed}</span>
          <CopyLink link={feed} label="Copy" variant="secondary" />
        </Card>
        <h3 className="mt-6 text-sm font-medium">Get listed in Spotify and Apple</h3>
        <p className="mt-0.5 text-sm text-ink-2">
          You do this once. After that, every public episode arrives there by itself.{!out && " Publish your first public episode before you start. They both ask for one."}
        </p>
        <ol className="mt-4 flex flex-col gap-5 text-[15px]">
          <li>
            <h4 className="text-sm font-medium">1. Show your email for a while</h4>
            <p className="mt-1 text-sm text-ink-2">
              Spotify sends a code to an address in your feed, to check that the show is yours. Anyone can read the address while it’s there, so take it away when you’re listed.
            </p>
            <form action={showEmailAction} className="mt-2.5 flex flex-wrap gap-2">
              <Input size="md" type="email" name="email" defaultValue={show.email ?? ""} placeholder="you@example.com" aria-label="Email in the feed" className="min-w-0 flex-1 basis-[220px]" />
              <Button type="submit" variant="secondary">
                {show.email ? "Change it" : "Show it"}
              </Button>
              {show.email && (
                <Button type="submit" name="do" value="clear">
                  Take it away
                </Button>
              )}
            </form>
            {error === "email" && <p role="alert" className="mt-2 text-[13.5px] font-medium text-destructive">That doesn’t look like an email address.</p>}
            {show.email && <p className="mt-2 text-[13.5px] text-muted-foreground">{show.email} is in your feed now.</p>}
          </li>
          <li>
            <h4 className="text-sm font-medium">2. Spotify</h4>
            <p className="mt-1 text-sm text-ink-2">
              Log in to{" "}
              <a href="https://creators.spotify.com/" target="_blank" rel="noreferrer" className={outside}>
                Spotify for Creators
              </a>
              , choose to add a show that already exists somewhere else, and paste your feed address.
            </p>
          </li>
          <li>
            <h4 className="text-sm font-medium">3. Apple Podcasts</h4>
            <p className="mt-1 text-sm text-ink-2">
              Log in to{" "}
              <a href="https://podcastsconnect.apple.com/" target="_blank" rel="noreferrer" className={outside}>
                Apple Podcasts Connect
              </a>
              , add a new show with an RSS feed, and paste the same address. Apple looks at each new show, which can take some days.
            </p>
          </li>
          <li>
            <h4 className="text-sm font-medium">Everywhere else</h4>
            <p className="mt-1 text-sm text-ink-2">Many other apps find shows through Apple’s list. Until then, people can paste your feed address into theirs.</p>
          </li>
        </ol>
      </FoldedSection>
    </ManageShell>
  );
}
