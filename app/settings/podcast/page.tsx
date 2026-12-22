import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { showEmailAction } from "@/app/actions";
import { CopyLink } from "@/components/copy-link";
import { SettingsShell } from "@/components/settings-shell";
import { ShowForm } from "@/components/show-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isAuthed } from "@/lib/auth";
import { readLanguages } from "@/lib/languages";
import { feedUrl, getShow, listEpisodes } from "@/lib/podcast";
import { getProfile } from "@/lib/profile";

export const metadata: Metadata = { title: "Podcast settings" };

const outside = "font-medium text-highlight hover:underline";

/** Settings > Podcast: the show as podcast apps see it, its feed, and how to get listed. */
export default async function PodcastSettingsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { error } = await searchParams;
  const show = getShow();
  const feed = feedUrl();
  const out = listEpisodes({ publicOnly: true }).length > 0;
  return (
    <SettingsShell current="podcast">
      <section aria-label="Your show" className="flex flex-col gap-4">
        <p className="text-[14.5px] text-ink-2">
          {show ? "This is what podcast apps show about your podcast." : "Name your podcast here, or just start: pick an audio file in a new post, and you’re asked for this before the first episode goes out."}
        </p>
        <ShowForm show={show} author={getProfile().name} submitLabel="Save" myLanguages={readLanguages()} />
      </section>

      {show && (
        <section aria-label="Feed" className="border-t pt-6">
          <h2 className="font-serif text-[25px] leading-none tracking-[-0.018em]">Your feed</h2>
          <p className="mt-2 text-[14.5px] text-ink-2">Podcast apps read your show from this address. It holds your public episodes. Followers-only episodes never appear in it.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-(--r-media) border bg-card px-4 py-3">
            <span className="min-w-0 flex-1 font-mono text-[13px] break-all select-all">{feed}</span>
            <CopyLink link={feed} label="Copy" />
          </div>
        </section>
      )}

      {show && (
        <section id="listing" aria-label="Get listed" className="scroll-mt-24 border-t pt-6">
          <h2 className="font-serif text-[25px] leading-none tracking-[-0.018em]">Get listed</h2>
          <p className="mt-2 text-[14.5px] text-ink-2">
            You do this once. After that, every public episode arrives there by itself.{!out && " Publish your first public episode before you start, they both ask for one."}
          </p>
          <ol className="mt-4 flex flex-col gap-5 text-[15px]">
            <li>
              <h3 className="font-medium">1. Show your email for a while</h3>
              <p className="mt-1 text-[14.5px] text-ink-2">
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
              <h3 className="font-medium">2. Spotify</h3>
              <p className="mt-1 text-[14.5px] text-ink-2">
                Log in to{" "}
                <a href="https://creators.spotify.com/" target="_blank" rel="noreferrer" className={outside}>
                  Spotify for Creators
                </a>
                , choose to add a show that already exists somewhere else, and paste your feed address.
              </p>
            </li>
            <li>
              <h3 className="font-medium">3. Apple Podcasts</h3>
              <p className="mt-1 text-[14.5px] text-ink-2">
                Log in to{" "}
                <a href="https://podcastsconnect.apple.com/" target="_blank" rel="noreferrer" className={outside}>
                  Apple Podcasts Connect
                </a>
                , add a new show with an RSS feed, and paste the same address. Apple looks at each new show, which can take some days.
              </p>
            </li>
            <li>
              <h3 className="font-medium">Everywhere else</h3>
              <p className="mt-1 text-[14.5px] text-ink-2">Many other apps find shows through Apple’s list. Until then, people can paste your feed address into theirs.</p>
            </li>
          </ol>
          {out && (
            <Link href="/podcast" className={buttonVariants({ variant: "secondary", className: "mt-5" })}>
              See your podcast
            </Link>
          )}
        </section>
      )}
    </SettingsShell>
  );
}
