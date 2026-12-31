"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ActorAvatar } from "@/components/actor-avatar";
import { followFromAction, type FollowAnswer } from "@/app/actions";
import { buttonVariants } from "@/components/ui/button";
import { fieldShellClass } from "@/components/ui/input";

/** Where the strip leads: what Publik is, and then a place to get one. */
const PUBLIK = "https://publik.social";
const START = "https://publik.social/start";
/** Mastodon's own list of servers to join, for people who'd like to follow for free. */
const FREE = "https://joinmastodon.org/servers";

/** Like, Repost and Reply lead visitors here: the box says why. */
const REACTS = {
  Like: { heading: "Like it from your app", line: "Likes and replies come from your own account." },
  Repost: { heading: "Repost it from your app", line: "Reposts come from your own account." },
  Reply: { heading: "Reply from your app", line: "Likes and replies come from your own account." },
};

type Step =
  | { at: "ask"; error?: Extract<FollowAnswer, { kind: "error" }>["error"]; host?: string }
  | { at: "either"; host: string }
  | { at: "email" }
  | { at: "app"; url: string; host: string; publik: boolean };

/**
 * The visitor's follow box. One field
 * takes an email address or a social one, and the server works out which
 * (readVisitor in lib/remote-follow): email signs up for essays, anything
 * else opens the reader's own app on her follow page. When it could be
 * either, the box asks. Below it, a strip for people who'd like a Publik of
 * their own: small at first, larger once they have followed, and gone for
 * someone who has one.
 */
export function FollowCta({
  handle,
  name,
  avatar = null,
  domain,
  approves = false,
  byEmail = false,
  invited = false,
  look = "card",
  tagline,
  className = "mt-9",
}: {
  handle: string;
  name?: string;
  avatar?: string | null;
  domain?: string;
  /** she reviews new followers: say so, or a "Requested" in their app reads as broken */
  approves?: boolean;
  /** she sends essays by email: the field takes an email address too */
  byEmail?: boolean;
  /** she sent the link to a friend herself: say so, and let them look around first */
  invited?: boolean;
  /** card: a box after something else. page: the sign-up page itself. slim: a row under an introduction */
  look?: "card" | "page" | "slim";
  /** what she writes, in her own line, on the sign-up page */
  tagline?: string;
  className?: string;
}) {
  const [typed, setTyped] = useState("");
  const [trap, setTrap] = useState("");
  const [step, setStep] = useState<Step>({ at: "ask" });
  const [flash, setFlash] = useState(false);
  const [react, setReact] = useState<keyof typeof REACTS | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const first = name?.split(/\s+/)[0];
  const who = first ?? "This site";
  const whose = first ? `${first}’s` : "these";
  const site = domain ?? "this site";

  // The Follow buttons up top are plain links to #follow. A jump alone left
  // people looking at a box that had been on screen all along, so bring it
  // into view, put the cursor in the field and light the box up.
  useEffect(() => {
    const show = () => {
      document.getElementById("follow")?.scrollIntoView({ behavior: "smooth", block: "center" });
      input.current?.focus({ preventScroll: true });
      setFlash(true);
      setTimeout(() => setFlash(false), 1200);
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href="#follow"]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      history.replaceState(null, "", "#follow");
      const pressed = (a as HTMLElement).dataset.react;
      setReact(pressed && pressed in REACTS ? (pressed as keyof typeof REACTS) : null);
      show();
    };
    document.addEventListener("click", onClick);
    if (location.hash === "#follow") show();
    return () => document.removeEventListener("click", onClick);
  }, []);

  const go = (way?: "social" | "email") => {
    if (!typed.trim()) {
      setStep({ at: "ask", error: "address" });
      input.current?.focus();
      return;
    }
    start(async () => {
      const answer = await followFromAction(typed, trap, way, location.pathname).catch((): FollowAnswer => ({ kind: "error", error: "failed" }));
      if (answer.kind === "error") {
        setStep({ at: "ask", error: answer.error, host: answer.host });
        return;
      }
      setStep(answer.kind === "app" ? { at: "app", url: answer.url, host: answer.host, publik: answer.publik } : answer.kind === "either" ? { at: "either", host: answer.host } : { at: "email" });
      // the form they were in is gone: read out what took its place
      requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
      if (answer.kind === "app") window.location.assign(answer.url);
    });
  };

  const copy = () =>
    navigator.clipboard?.writeText(handle).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );

  const heading = {
    ask: invited && first ? `${first} invited you` : react ? REACTS[react].heading : name ? `Follow ${look === "page" ? name : first}` : "Follow",
    either: "Which would you like?",
    email: "Check your inbox",
    app: step.at === "app" && step.publik ? "Over to your Publik" : "Over to your app",
  }[step.at];
  const line = {
    ask: invited ? `This is where ${first} shares photos and writing. You can look around without an account.` : react ? `${REACTS[react].line} Follow ${first ?? "this page"}, and do it there.` : look === "slim" ? "New essays, by email or in your app." : tagline || `New essays and notes from ${site}, wherever you like to read.`,
    either: step.at === "either" ? `${step.host} can do both.` : "",
    email: "Say yes in the email, and new essays and newsletters arrive there.",
    app: `Say yes there, and ${whose} posts show up with everyone else you follow.`,
  }[step.at];

  // whoever comes from an invitation gets the inviter's name at sign-up too
  const ownStart = invited && domain ? `${START}?from=${encodeURIComponent(domain)}` : START;
  // a friend from Instagram has no username to type: without email the field is for the few who do
  const folded = invited && !byEmail;

  const card = look === "card";
  const Heading = look === "page" ? "h1" : "h2";
  const link = "font-medium text-ink-2 underline underline-offset-[3px]";
  const rss = (
    <a href="/feed.xml" className={link}>
      RSS
    </a>
  );
  const error = step.at === "ask" ? step.error : undefined;
  const problem = !error ? null : error === "address" ? (
    byEmail ? (
      <>That doesn&rsquo;t look complete. Try something like you@gmail.com, or you@mastodon.social.</>
    ) : (
      <>That doesn&rsquo;t look complete. It looks like you@you.publik.social, or you@mastodon.social.</>
    )
  ) : error === "nomail" ? (
    <>That address can&rsquo;t get email. Is the part after the @ spelled right?</>
  ) : error === "name" ? (
    <>Add your own name, like you@{step.at === "ask" ? step.host : ""}.</>
  ) : error === "unreachable" ? (
    <>
      Your app didn&rsquo;t answer. Search for <b className="font-semibold text-ink-2">{handle}</b> there instead.{" "}
      <button type="button" onClick={copy} className={link}>
        {copied ? "Copied" : "Copy it"}
      </button>
    </>
  ) : error === "noemail" ? (
    <>
      {who} doesn&rsquo;t send essays by email yet. You can follow with your full username from Publik, Mastodon or an app like them, or by {rss}.
    </>
  ) : error === "wait" ? (
    <>Too many tries just now. Wait an hour, then try again.</>
  ) : (
    <>That didn&rsquo;t work. Try again in a few minutes.</>
  );

  return (
    <section
      id="follow"
      aria-label="Follow"
      className={`@container scroll-mt-24 rounded-(--r-panel) transition-shadow duration-500 ${card ? "overflow-hidden border bg-card" : ""} ${flash && card ? "ring-2 ring-highlight" : "ring-0 ring-transparent"} ${className}`}
    >
      <div className={card ? "px-5 pt-6 pb-[22px] @min-[480px]:px-8 @min-[480px]:pt-[30px] @min-[480px]:pb-7" : look === "slim" ? "grid gap-x-8 @min-[640px]:grid-cols-[1fr_1.25fr] @min-[640px]:items-center" : ""}>
        <div className={look === "page" ? "" : look === "slim" ? "flex items-center gap-4" : "flex gap-4 @min-[480px]:gap-6"}>
          {name && !card && <ActorAvatar src={avatar} name={name} handle={handle} size={look === "page" ? 112 : 60} />}
          {name && card && (
            <span className="shrink-0">
              <span className="@min-[480px]:hidden">
                <ActorAvatar src={avatar} name={name} handle={handle} size={64} />
              </span>
              <span className="hidden @min-[480px]:block">
                <ActorAvatar src={avatar} name={name} handle={handle} size={88} />
              </span>
            </span>
          )}
          <div className="min-w-0">
            <Heading ref={title} tabIndex={-1} className={`font-serif leading-none text-balance outline-none ${look === "page" ? "mt-6 text-[44px] tracking-[-0.03em] @min-[440px]:text-[60px]" : look === "slim" ? "text-[27px] tracking-[-0.02em]" : "text-[32px] tracking-[-0.022em] @min-[480px]:text-[40px]"}`}>
              {heading}
            </Heading>
            <p className={look === "slim" ? "mt-1 text-[14px] leading-[1.4] text-muted-foreground" : look === "page" ? "mt-2.5 font-serif text-[19px] leading-[1.42] text-balance text-ink-2 @min-[480px]:mt-3 @min-[480px]:text-[21px]" : "mt-1.5 font-serif text-[16.5px] leading-[1.42] text-balance text-ink-2 @min-[480px]:mt-2 @min-[480px]:text-[18px]"}>{line}</p>
          </div>
        </div>

        {invited && step.at === "ask" && (
          <>
            <Link href="/" className={`${buttonVariants({ size: "lg" })} mt-6 w-full`}>See what {first} shares</Link>
            {!folded && <h3 className="mt-7 border-t pt-5 text-[15px] font-semibold">Follow {first}</h3>}
          </>
        )}
        {step.at === "ask" && folded && !open && (
          <button type="button" onClick={() => setOpen(true)} className={`mt-5 block w-full border-t pt-4 text-left text-[15px] ${link}`}>
            I have a Publik or I&rsquo;m on Mastodon
          </button>
        )}
        {step.at === "ask" && (!folded || open) && (
          <form
            noValidate
            className={invited ? "mt-3" : look === "slim" ? "mt-5 @min-[640px]:mt-0" : "mt-6"}
            onSubmit={(e) => {
              e.preventDefault();
              go();
            }}
          >
            <div className={`relative flex h-[60px] items-center gap-1.5 pr-[7px] pl-4 @min-[480px]:pl-5 ${fieldShellClass} rounded-[18px]!`}>
              <label className="sr-only" htmlFor="follow-address">
                {byEmail ? "Your email or full username" : "Your full username, from Publik, Mastodon or an app like them"}
              </label>
              <input
                ref={input}
                id="follow-address"
                type="text"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (error) setStep({ at: "ask" });
                }}
                placeholder={byEmail ? "Email or full username" : "@you@you.publik.social"}
                aria-invalid={error === "address" || error === "nomail" || error === "name" || undefined}
                aria-describedby="follow-note"
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground @min-[480px]:text-[17px]"
              />
              {/* people never see or reach this one; bots fill it in */}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} className="absolute -left-[9999px] size-px opacity-0" />
              <button type="submit" disabled={pending} className={`${buttonVariants({ size: "lg", variant: invited ? "secondary" : "default" })} h-[46px]! px-[18px]! @min-[480px]:px-[22px]!`}>
                {pending ? "One moment…" : "Follow"}
              </button>
            </div>
            <p id="follow-note" role={error ? "alert" : undefined} className={`mt-3 text-[13.5px] leading-[1.45] empty:hidden ${error ? "text-ink-2" : "text-muted-foreground"}`}>
              {problem ??
                (look === "slim" ? null : byEmail
                  ? `Your email gets you new essays and newsletters. A full username from Publik, Mastodon or an app like them gets you everything ${first ?? "this page"} shares with followers.`
                  : "Your full username from Publik, Mastodon or an app like them.")}
            </p>
            {!byEmail && !invited && (
              <p className="mt-5 border-t pt-4 text-[15px] leading-[1.5] text-ink-2">
                <b className="block font-semibold text-foreground">Don&rsquo;t have one?</b>
                You can read this page without an account. To follow, get a{" "}
                <a href={FREE} target="_blank" rel="noopener" className={link}>
                  free Mastodon account
                </a>{" "}
                or{" "}
                <a href={ownStart} target="_blank" rel="noopener" className={link}>
                  your own Publik
                </a>
                . You can also use {rss}.
              </p>
            )}
          </form>
        )}

        {step.at !== "ask" && (
          <div className={`${look === "slim" ? "mt-5 @min-[640px]:mt-0" : "mt-6"} rounded-[18px] bg-muted px-5 py-[17px] text-[15px] leading-[1.5] text-ink-2`}>
            <b className="block font-semibold break-words text-foreground">
              {step.at === "app" ? `Opening ${step.host}` : step.at === "email" ? `We wrote to ${typed.trim()}` : typed.trim()}
            </b>
            {step.at === "app" && (approves ? `${who} approves new followers, so it says “requested” until then.` : "If nothing happened, open it again.")}
            {step.at === "email" && "Nothing after a few minutes? Look in spam. If you’re already on the list, there’s nothing more to do. Every email has a link to unsubscribe, which deletes your address."}
            {step.at === "either" && "Follow from there, or get new essays by email?"}
            <div className="mt-3.5 flex flex-wrap gap-2 empty:hidden">
              {step.at === "app" && (
                <a href={step.url} className={buttonVariants({ variant: "secondary" })}>
                  Open it again
                </a>
              )}
              {step.at === "either" && (
                <>
                  <button type="button" disabled={pending} onClick={() => go("social")} className={buttonVariants()}>
                    Follow from there
                  </button>
                  <button type="button" disabled={pending} onClick={() => go("email")} className={buttonVariants({ variant: "secondary" })}>
                    Send me email
                  </button>
                </>
              )}
            </div>
            {step.at !== "app" && (
              <button type="button" onClick={() => setStep({ at: "ask" })} className={`mt-3 block text-[13.5px] ${link}`}>
                Use another one
              </button>
            )}
          </div>
        )}
      </div>

      {step.at === "email" || (step.at === "app" && !step.publik) ? (
        <div className={`bg-warm ${card ? "" : "mt-7 rounded-(--r-panel)"} px-5 pt-[22px] pb-6 @min-[480px]:px-8 @min-[480px]:pt-[26px] @min-[480px]:pb-7`}>
          <OwnAddress className="text-[27px] @min-[480px]:text-[32px]" />
          <p className="mt-2 mb-[18px] max-w-[48ch] text-[15px] leading-[1.45] text-pretty text-ink-2">
            {first ? `${first}’s page` : "This page"} is made with Publik: your own place for photos and writing, that people can follow from anywhere.
          </p>
          <a href={ownStart} target="_blank" rel="noopener" className={buttonVariants()}>
            Set up your own
          </a>
        </div>
      ) : step.at === "app" ? null : !card ? (
        <p className="mt-7 text-[13.5px] leading-[1.45] text-muted-foreground">
          This page is made with Publik.{" "}
          <a href={invited ? ownStart : PUBLIK} target="_blank" rel="noopener" className={link}>
            Get one of your own
          </a>
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 bg-warm px-5 py-[18px] @min-[480px]:pr-5 @min-[480px]:pl-8">
          <div>
            <OwnAddress className="text-[23px]" />
            <p className="mt-1 text-[13.5px] leading-[1.4] text-ink-2">{invited ? "Get a Publik of your own, for your photos and writing." : "This page is made with Publik. Get one of your own."}</p>
          </div>
          <a href={invited ? ownStart : PUBLIK} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
            {invited ? "Get your own" : "See how it works"}
          </a>
        </div>
      )}
    </section>
  );
}

function OwnAddress({ className }: { className: string }) {
  return (
    <p className={`font-serif leading-[1.1] tracking-[-0.015em] ${className}`}>
      <span className="text-highlight">yourname</span>.publik.social
    </p>
  );
}
