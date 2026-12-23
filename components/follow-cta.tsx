"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Copy, MailCheck, Rss } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { remoteFollowAction, requestEssaysAction } from "@/app/actions";
import { buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";

/** Where a visitor without an address gets one. */
const OWN_PUBLIK = "https://publik.social/start";

/**
 * The visitor follow box (issue #6, redrawn in design round 3). Publik is
 * single-actor, so following happens in the reader's own app: they type
 * their address, their server's follow page opens with her address filled
 * in (WebFinger subscribe link, lib/remote-follow). Copying her address and
 * RSS are the other doors. No fediverse jargon up front; the fine print
 * explains the open standard for the curious. The handle comes from the
 * server: PUBLIC_ORIGIN is not exposed to client bundles.
 */
export function FollowCta({
  handle,
  name,
  avatar = null,
  domain,
  approves = false,
  byEmail = false,
}: {
  handle: string;
  name?: string;
  avatar?: string | null;
  domain?: string;
  /** she reviews new followers: say so, or a "Requested" in their app reads as broken */
  approves?: boolean;
  /** she sends essays by email: offer that first, the app second */
  byEmail?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [address, setAddress] = useState("");
  const [error, setError] = useState<"empty" | "address" | "unreachable" | null>(null);
  const [flash, setFlash] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const first = name?.split(/\s+/)[0];
  const site = domain ?? "this site";
  const [way, setWay] = useState<"email" | "app">(byEmail ? "email" : "app");

  // The Follow buttons up top are plain links to #follow. A jump alone left
  // people looking at a box that had been on screen all along, so bring it
  // into view, put the cursor in the address field and light the box up.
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
      show();
    };
    document.addEventListener("click", onClick);
    if (location.hash === "#follow") show();
    return () => document.removeEventListener("click", onClick);
  }, []);

  const copy = () =>
    navigator.clipboard?.writeText(handle).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );

  return (
    <section
      id="follow"
      aria-label="Follow"
      className={`mt-9 scroll-mt-24 rounded-(--r-panel) border bg-card transition-shadow duration-500 ${flash ? "ring-2 ring-highlight" : "ring-0 ring-transparent"} px-[18px] pt-[22px] sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-[22px] sm:px-7 sm:pt-7`}
    >
      {name && (
        <span className="story-ring mb-3.5 inline-block self-start sm:mb-0">
          <span className="block rounded-[var(--av-ring-r)] bg-card p-[2px]">
            <ActorAvatar src={avatar} name={name} handle={handle} size={60} />
          </span>
        </span>
      )}
      <div className="min-w-0">
        <h2 className="max-w-[300px] font-serif text-[31px] leading-[1.02] tracking-[-0.022em] text-balance sm:text-[36px]">
          {first ? `Read ${first} where you already read.` : "Follow where you already read."}
        </h2>
        <p className="mt-2 max-w-[44ch] font-serif text-[17.5px] leading-[1.45] text-ink-2">
          {way === "email"
            ? `New essays from ${site}, in full, in your inbox. No account, no password.`
            : `New essays and notes from ${site}, in the app you already use. No new account, no new app.`}
        </p>
        {byEmail && (
          <div role="group" aria-label="How to follow" className="mt-[18px] flex w-fit gap-0.5 rounded-lg bg-muted p-1">
            {(["email", "app"] as const).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={way === w}
                onClick={() => setWay(w)}
                className={`h-8 rounded-md px-3 text-[13.5px] font-medium transition-colors ${
                  way === w ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {w === "email" ? "By email" : "In your app"}
              </button>
            ))}
          </div>
        )}
        {way === "email" && <EmailSignup inputRef={input} first={first} />}
        {way === "app" && (
        <>
        <form
          className="mt-[18px] flex gap-2 max-sm:flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (address.trim() === "") {
              setError("empty");
              input.current?.focus();
              return;
            }
            setError(null);
            start(async () => {
              const res = await remoteFollowAction(address);
              if ("url" in res) window.location.assign(res.url);
              else setError(res.error);
            });
          }}
        >
          <label className="sr-only" htmlFor="follow-address">
            Your address, the one you log in with
          </label>
          <input
            ref={input}
            id="follow-address"
            type="text"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="off"
            spellCheck={false}
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setError(null);
            }}
            placeholder="e.g. you@you.publik.social"
            aria-invalid={error === "address" || error === "empty" || undefined}
            aria-describedby={error ? "follow-error" : undefined}
            className={`${fieldClass} h-[46px] px-3.5 sm:flex-1`}
          />
          <button
            type="submit"
            disabled={pending}
            className="h-[46px] shrink-0 rounded-lg bg-highlight px-[22px] text-[15px] font-medium text-white transition hover:opacity-90 active:scale-[0.98] disabled:opacity-70 dark:text-background"
          >
            {pending ? "Opening…" : "Follow"}
          </button>
        </form>
        {!error && (
          <p className="mt-2.5 text-[13.5px] leading-[1.45] text-ink-2">
            Use your own address, from Publik, Mastodon or an app like them. That app opens so you can follow there.
            {approves && <> {first ?? "This site"} approves new readers, so it shows as requested until then.</>}
          </p>
        )}
        {error && (
          <p id="follow-error" role="alert" className="mt-2.5 text-[13.5px] leading-[1.45] text-ink-2">
            {error === "empty" ? (
              <>Type your own address first, like you@you.publik.social or you@mastodon.social. We&rsquo;ll send you to your app to say yes.</>
            ) : error === "address" ? (
              <>That doesn&rsquo;t look like an address. It looks like you@you.publik.social or you@mastodon.social.</>
            ) : (
              <>
                Your app didn&rsquo;t answer. Copy <b className="font-semibold">{handle}</b> and search for it there instead.
              </>
            )}
          </p>
        )}
        </>
        )}
        <p className="mt-3.5 flex flex-wrap gap-x-[18px] gap-y-2 text-[14px] text-ink-2">
          <button type="button" onClick={copy} className="inline-flex items-center gap-2 border-b border-current pb-px font-medium">
            {copied ? <Check className="size-3.5" strokeWidth={2} /> : <Copy className="size-3.5" strokeWidth={1.6} />}
            {copied ? "Copied" : "Copy address"}
          </button>
          <a href="/feed.xml" className="inline-flex items-center gap-2 border-b border-current pb-px font-medium">
            <Rss className="size-3.5" strokeWidth={1.6} />
            RSS
          </a>
        </p>
        <div className="mt-[18px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-2xl bg-muted py-3 pr-3 pl-4">
          <p className="text-[14.5px] leading-[1.4] text-ink-2">Want a page like this one?</p>
          <a href={OWN_PUBLIK} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
            Set up your own Publik
          </a>
        </div>
      </div>
      <p className="col-span-full mt-[22px] border-t pt-[13px] pb-[15px] text-[13px] leading-[1.5] text-muted-foreground">
        <b className="font-semibold text-ink-2">The fine print.</b>{" "}
        {way === "email" ? (
          <>
            Your address is only used to send {first ? `${first}’s` : "these"} essays. Nobody tracks what you open, and every
            email has a link to unsubscribe, which deletes your address.
          </>
        ) : (
          <>
            {domain ?? "This site"} speaks the open standard behind Mastodon, Pixelfed and others, so you can follow from any of
            them. Nobody here sees your password, and you can unfollow from wherever you followed.
          </>
        )}
      </p>
    </section>
  );
}

const SIGNUP_ERRORS: Record<string, string> = {
  empty: "Type your email address first.",
  address: "That doesn’t look like an email address.",
  wait: "Too many tries just now. Wait an hour, then try again.",
  off: "Essays by email was just turned off here. You can follow in your app instead.",
  failed: "We couldn’t send the confirmation email. Try again in a few minutes.",
};

/** Essays by email: an address, then a confirmation email (lib/email/readers.ts). */
export function EmailSignup({ inputRef, first }: { inputRef?: React.RefObject<HTMLInputElement | null>; first?: string }) {
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (sentTo) {
    return (
      <div role="status" className="mt-[18px] flex gap-3 rounded-2xl bg-muted px-4 py-3.5">
        <MailCheck className="mt-0.5 size-5 shrink-0" strokeWidth={1.5} />
        <p className="text-[14.5px] leading-[1.5] text-ink-2">
          <b className="block font-semibold text-foreground">Check your inbox.</b>
          We sent a link to {sentTo}. Open it and you&rsquo;re on the list. Nothing after a few minutes? Look in spam. If
          you&rsquo;re already on the list, there&rsquo;s nothing more to do.
        </p>
      </div>
    );
  }
  return (
    <form
      noValidate
      className="mt-3 flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const typed = email.trim();
        if (!typed) {
          setError("empty");
          input.current?.focus();
          return;
        }
        setError(null);
        start(async () => {
          const result = await requestEssaysAction(typed, trap).catch(() => "failed" as const);
          if (result === "sent") setSentTo(typed);
          else setError(result);
        });
      }}
    >
      <label className="sr-only" htmlFor="follow-email">
        Your email address
      </label>
      <input
        ref={input}
        id="follow-email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setError(null);
        }}
        placeholder="you@example.com"
        aria-invalid={error === "address" || error === "empty" || undefined}
        aria-describedby="follow-email-note"
        className={`${fieldClass} h-[46px] px-3.5 sm:w-auto sm:flex-1`}
      />
      {/* people never see or reach this one; bots fill it in */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        value={trap}
        onChange={(e) => setTrap(e.target.value)}
        className="absolute -left-[9999px] size-px opacity-0"
      />
      <button
        type="submit"
        disabled={pending}
        className="h-[46px] shrink-0 rounded-lg bg-highlight px-[22px] text-[15px] font-medium text-white transition hover:opacity-90 active:scale-[0.98] disabled:opacity-70 max-sm:w-full dark:text-background"
      >
        {pending ? "Sending…" : "Subscribe"}
      </button>
      <p id="follow-email-note" role={error ? "alert" : undefined} className="basis-full pt-0.5 text-[13.5px] leading-[1.45] text-ink-2">
        {error ? SIGNUP_ERRORS[error] : `You’ll get one email to confirm, then ${first ? `${first}’s ` : ""}new essays as they’re published.`}
      </p>
    </form>
  );
}
