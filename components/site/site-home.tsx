import Link from "next/link";
import { Check } from "lucide-react";
import { site } from "@/lib/site";
import { StoryAvatar } from "@/components/story-avatar";
import { PostCard } from "@/components/post-card";
import { ReplyList } from "@/components/reading-footer";
import { ArchiveItem } from "@/components/archive-item";
import { SiteFooter, SiteHeader, kicker, priceLine } from "@/components/site/site-chrome";
import { StoryFrame } from "@/components/site/story-frame";
import { essay, juni, lea, photoPost, reply, stories } from "@/components/site/samples";

/**
 * publik.social's home page (site mode). The pictures of Publik are the
 * app's own components with sample people, so they always look like the
 * app does today.
 */
const wrap = "mx-auto max-w-[1240px] px-5 sm:px-[4vw]";
const h2 = "mt-[22px] mb-[18px] font-display text-[clamp(36px,4.4vw,58px)] leading-[1.02] tracking-[-0.025em]";
const stand = "max-w-[32em] font-serif text-[clamp(20px,1.8vw,24px)] leading-[1.42] text-ink-2";
const btn = "inline-flex h-[46px] items-center rounded-full px-5 text-[15px] font-medium whitespace-nowrap transition";
const primary = `${btn} bg-primary text-primary-foreground hover:bg-primary/90`;
const outline = `${btn} border border-foreground hover:bg-muted`;
const section = "pt-[clamp(72px,10vw,150px)]";

function Caption({ children }: { children: React.ReactNode }) {
  return <figcaption className={`${kicker} mt-3 text-muted-foreground`}>{children}</figcaption>;
}

export function SiteHome({ now }: { now: number }) {
  const story = stories(now);
  return (
    <div className="min-h-screen overflow-x-clip">
      <SiteHeader />
      <main>
        {/* hero */}
        <div className={wrap}>
          <h1 className="mt-14 font-display text-[clamp(52px,9vw,132px)] leading-[1.04] font-[360] tracking-[-0.03em]">
            Social media
            <i className="block font-[340]">that belongs to&nbsp;you.</i>
          </h1>
          <div className="mt-10 grid items-end gap-6 border-t pt-7 md:grid-cols-[7fr_5fr]">
            <p className="font-serif text-[clamp(20px,1.7vw,23px)] leading-[1.42]">
              Post under your own name, follow the people you care about, and talk with them on Publik, Mastodon or Threads. No ads, no
              algorithm, no tracking.
            </p>
            <div>
              <div className="flex flex-wrap gap-2.5">
                <Link href="/start" className={primary}>Start your free trial</Link>
                <a href="#address" className={outline}>How it works</a>
              </div>
              <p className="mt-[18px] text-[13.5px] text-muted-foreground">{priceLine()}</p>
            </div>
          </div>

          {/* what it looks like: the real components, sample people */}
          <div className="mt-[clamp(48px,6vw,80px)] grid items-center gap-[clamp(16px,2vw,28px)] lg:grid-cols-[7fr_3fr_4fr]">
            <figure>
              <div className="surface px-6 pt-5 pb-1">
                <StoryAvatar
                  visitor
                  stories={story}
                  name={lea.name}
                  handle={lea.handle}
                  avatarSrc={lea.avatar}
                  bio="Drawing, walking, the odd essay."
                  tagline="Lisbon"
                  now={now}
                  tally="2 essays · 31 notes · since 2026"
                />
              </div>
              <Caption>Your profile. Tap the arch to watch the story</Caption>
            </figure>
            <figure className="max-lg:max-w-[260px]" inert>
              <StoryFrame story={story[0]} name={lea.name} handle={lea.handle} avatar={lea.avatar} />
              <Caption>Stories, gone after a day</Caption>
            </figure>
            <figure inert>
              <div className="surface px-5 pb-1">
                <PostCard post={photoPost(now)} now={now} avatarName={lea.name} avatarSrc={lea.avatar} handle={lea.handle} />
                <ReplyList replies={[reply(now)]} now={now} className="mb-2" />
              </div>
              <Caption>A reply from {juni.handle.split("@")[2]}</Caption>
            </figure>
          </div>
        </div>

        {/* the address */}
        <section id="address" className={section}>
          <div className={wrap}>
            <div className="border-t" />
            <h2 className={h2}>An address that&rsquo;s yours.</h2>
            <p className={stand}>
              Pick a username and you get your own address. Like an email address, it works across apps: people can follow and reply to
              you from Publik, Mastodon, Threads or wherever they are.
            </p>
            <p className="mt-[clamp(28px,4vw,56px)] font-serif text-[clamp(30px,7.6vw,110px)] leading-none tracking-[-0.03em] break-all">
              @you@<i>yourname</i>.com
            </p>
            <p className="mt-4 font-serif text-[clamp(18px,1.6vw,22px)] text-ink-2">
              or <b className="font-normal text-highlight">@you@<i>you</i>.{site.hostedDomain}</b> if you don&rsquo;t have your own domain.
            </p>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                ["you", "Your username. Your name, a nickname, anything you like."],
                [`yourname.com or ${site.hostedDomain}`, "Your home on the network. Your posts and followers live there, not on a big tech server."],
                ["the @ signs", "How people on Publik, Mastodon, Threads and other apps find you, follow you and reply."],
              ].map(([k, v]) => (
                <div key={k} className="border-l border-highlight pt-12 pl-4">
                  <span className={`${kicker} text-highlight`}>{k}</span>
                  <p className="mt-2 font-serif text-[16.5px] leading-normal">{v}</p>
                </div>
              ))}
            </div>
            <p className="mt-12 max-w-[30em] border-t pt-[22px] font-serif text-[clamp(22px,2.4vw,30px)] leading-[1.3] tracking-[-0.012em]">
              Your friends don&rsquo;t need their own Publik account. They can follow and reply from Threads, Mastodon, Pixelfed or a feed reader.
            </p>
          </div>
        </section>

        {/* formats */}
        <section className={section}>
          <div className={wrap}>
            <div className="border-t" />
            <h2 className={h2}>Short notes and long essays, in one place.</h2>
            <div className="mt-10 grid items-start gap-[clamp(28px,5vw,72px)] lg:grid-cols-2">
              <ol>
                {[
                  ["Notes", "short posts"],
                  ["Photos", "stand alone or in carousels, with descriptions"],
                  ["Essays", "long form writing with images and a cover"],
                  ["Video", "short, long, tall or wide"],
                  ["Stories", "text or video gone after 24 hours"],
                ].map(([k, v]) => (
                  <li key={k} className="flex items-baseline gap-2.5 border-b py-3">
                    <b className="font-serif text-[26px] font-normal tracking-[-0.015em]">{k}</b>
                    <i aria-hidden className="flex-1 -translate-y-1.5 border-b-[1.5px] border-dotted border-muted-foreground" />
                    <span className="max-w-[15em] text-right text-[15px] text-ink-2">{v}</span>
                  </li>
                ))}
              </ol>
              <figure inert>
                <div className="surface px-6 pb-1">
                  <ArchiveItem post={essay(now)} now={now} admin={false} lead />
                </div>
                <Caption>An essay on your profile</Caption>
              </figure>
            </div>
          </div>
        </section>

        {/* pricing */}
        <section id="pricing" className={section}>
          <div className={wrap}>
            <div className="border-t" />
            <h2 className={h2}>Two ways in.</h2>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              <div className="surface flex flex-col p-6">
                <span className={`${kicker} text-highlight`}>Recommended</span>
                <p className="mt-1 font-serif text-[30px]">Hosted</p>
                <p className="mt-3 font-serif text-[40px] leading-none">€{site.priceLabel} <small className="font-sans text-[15px] text-muted-foreground">a month</small></p>
                <p className="mt-1.5 text-[14px] text-muted-foreground">After a {site.trialDays}-day free trial · no card needed</p>
                <ul className="mt-5 flex-1 space-y-2 text-[15px]">
                  {["We run it: updates and backups included", `you.${site.hostedDomain}, or your own domain`, "Stored in the EU",
                    "Download everything, any time, to back up or move", "Never sold, never used to train AI", "No ads, no tracking"].map((t) => (
                    <li key={t} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-highlight" />{t}</li>
                  ))}
                </ul>
                <Link href="/start" className={`${primary} mt-6 w-fit`}>Start your free trial</Link>
              </div>
              <div className="surface flex flex-col p-6">
                <span className={`${kicker} text-muted-foreground`}>For the hands-on</span>
                <p className="mt-1 font-serif text-[30px]">Run it yourself</p>
                <p className="mt-3 font-serif text-[40px] leading-none">Free <small className="font-sans text-[15px] text-muted-foreground">software</small></p>
                <p className="mt-1.5 text-[14px] text-muted-foreground">You pay your own host</p>
                <ul className="mt-5 flex-1 space-y-2 text-[15px]">
                  {["You run it, on a server of your choice", "Your own domain", "On your own server, wherever you choose",
                    "Nobody but you decides what happens to it"].map((t) => (
                    <li key={t} className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-muted-foreground" />{t}</li>
                  ))}
                </ul>
                <a href="https://github.com/annaloverus/publik" className={`${outline} mt-6 w-fit`}>Get it on GitHub</a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
