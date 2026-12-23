"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Copy, X } from "lucide-react";
import { joinFromAppAction, signInToJoinAction } from "@/app/groups/actions";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";

export type JoinOutcome = "joined" | "requested";
export type JoinProblem = "server" | "unsupported" | "expired" | "denied" | "failed";

const PROBLEMS: Record<JoinProblem, string> = {
  server: "That doesn’t look like a server. It looks like mastodon.social, or your whole address.",
  unsupported: "Your server doesn’t offer signing in from here. Use “Another app” below instead.",
  expired: "That took a little too long. Try again.",
  denied: "You didn’t allow it on your server, so nothing happened.",
  failed: "Your server couldn’t follow the group. Try again, or use “Another app” below.",
};

/**
 * Joining (groups phase 2, the Clubhouse join sheet Anna picked). The warm
 * panel on the page opens a sheet: Sign in with Mastodon first (their own
 * server follows the group for them), then "Another app?" with the address
 * to follow by hand. The rules come along, and on hosted copies one quiet
 * line about Publik.
 */
export function JoinBox({
  groupId,
  name,
  handle,
  approve,
  membersOnly = false,
  rules = "",
  trial = null,
  outcome = null,
  problem = null,
}: {
  groupId: string;
  name: string;
  handle: string;
  approve: boolean;
  membersOnly?: boolean;
  rules?: string;
  /** hosted copies: a link to try Publik */
  trial?: string | null;
  /** back from signing in */
  outcome?: JoinOutcome | null;
  problem?: JoinProblem | null;
}) {
  const [open, setOpen] = useState(problem != null);

  if (outcome) {
    return (
      <section aria-label={`Joined ${name}`} className="rounded-(--r-panel) bg-warm p-5 sm:p-6">
        <h2 className="font-display text-[26px] leading-tight italic">{outcome === "joined" ? "You’re in." : "Asked."}</h2>
        <p className="mt-1 text-[14.5px] leading-[1.5] text-ink-2">
          {outcome === "joined"
            ? `Posts from ${name} will show up in your home feed. To post, mention ${handle}${membersOnly ? " in a post for mentioned people only" : ""}.`
            : `The host lets each new member in. Once you’re in, posts from ${name} show up in your home feed.`}
        </p>
      </section>
    );
  }

  return (
    <>
      <section aria-label={`Join ${name}`} className="rounded-(--r-panel) bg-warm p-5 sm:p-6">
        <h2 className="font-display text-[26px] leading-tight italic">Pull up a chair.</h2>
        <p className="mt-1 text-[14.5px] leading-[1.5] text-ink-2">
          {membersOnly
            ? `Ask to join ${name} free, from the app you already use. The host lets each new member in, and only members can read it.`
            : `Join ${name} free, from the app you already use: Publik, Mastodon and most others work. You can read along without joining.${approve ? " The host lets each new member in." : ""}`}
        </p>
        <Button type="button" size="lg" className="mt-4 w-full sm:w-auto" onClick={() => setOpen(true)}>
          {membersOnly || approve ? "Ask to join" : "Join"}
        </Button>
      </section>
      {open && (
        <JoinSheet
          groupId={groupId}
          name={name}
          handle={handle}
          membersOnly={membersOnly}
          rules={rules}
          trial={trial}
          problem={problem}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function JoinSheet({
  groupId,
  name,
  handle,
  membersOnly,
  rules,
  trial,
  problem,
  onClose,
}: {
  groupId: string;
  name: string;
  handle: string;
  membersOnly: boolean;
  rules: string;
  trial: string | null;
  problem: JoinProblem | null;
  onClose: () => void;
}) {
  const [server, setServer] = useState("");
  const [error, setError] = useState<string | null>(problem ? PROBLEMS[problem] : null);
  const [address, setAddress] = useState("");
  const [otherError, setOtherError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    field.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const copy = () =>
    navigator.clipboard?.writeText(handle).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-foreground/25 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Join ${name}`}
        className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-(--r-panel) bg-card px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl sm:max-w-[440px] sm:rounded-(--r-panel) sm:px-7 sm:pt-6"
      >
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-border sm:hidden" />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-lg text-ink-2 hover:bg-muted max-sm:hidden">
          <X className="size-4" />
        </button>
        <h2 className="pr-8 font-display text-[26px] leading-tight">
          {membersOnly ? `Ask to join ${name}.` : `Join ${name}.`} <span className="italic">It’s free.</span>
        </h2>

        <form
          className="mt-5 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            if (!server.trim()) return setError(PROBLEMS.server);
            start(async () => {
              const res = await signInToJoinAction(groupId, server);
              if ("url" in res) window.location.assign(res.url);
              else setError(res.error === "server" ? PROBLEMS.server : PROBLEMS.unsupported);
            });
          }}
        >
          <label htmlFor="join-server" className="text-sm font-medium">
            Your Mastodon server
          </label>
          <input
            ref={field}
            id="join-server"
            value={server}
            onChange={(e) => setServer(e.target.value)}
            placeholder="mastodon.social"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="url"
            className={`${fieldClass} h-11 px-3.5`}
          />
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Opening your server…" : "Sign in with Mastodon"}
          </Button>
          <p className="text-xs leading-[1.5] text-muted-foreground">
            You sign in on your own server and allow one thing: following the group. We don’t keep anything. GoToSocial, Pleroma and other apps like Mastodon work too.
          </p>
          {error && (
            <p role="alert" className="text-[13px] font-medium text-destructive">
              {error}
            </p>
          )}
        </form>

        <details className="group/other mt-5 border-t pt-4">
          <summary className="cursor-pointer list-none text-[14.5px] font-medium">
            Use another app? <span className="text-muted-foreground group-open/other:hidden">Show how</span>
          </summary>
          <form
            className="mt-3 flex gap-2 max-sm:flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              setOtherError(null);
              if (!address.trim()) return setOtherError("address");
              start(async () => {
                const res = await joinFromAppAction(groupId, address);
                if ("url" in res) window.location.assign(res.url);
                else setOtherError(res.error);
              });
            }}
          >
            <label className="sr-only" htmlFor="join-address">
              Your address
            </label>
            <input
              id="join-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="you@yourserver.social"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={`${fieldClass} h-10 px-3 sm:flex-1`}
            />
            <Button type="submit" variant="secondary" disabled={pending}>
              Open my app
            </Button>
          </form>
          {otherError && (
            <p className="mt-2 text-[13px] text-destructive">
              {otherError === "address" ? "That doesn't look like an address. It looks like you@yourserver.social." : "Couldn't reach your server. Copy the group's address instead."}
            </p>
          )}
          <p className="mt-3 text-[13.5px] leading-[1.7] text-ink-2">
            Or copy{" "}
            <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2 py-0.5 align-middle font-mono text-[13px] text-foreground">
              {handle}
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </button>
            , search for it in your app and follow it. {membersOnly ? "To post, mention the address in a post for mentioned people only." : "To post, include the address in a public post."} To leave, unfollow it there.
          </p>
        </details>

        {rules.trim() && (
          <div className="mt-5 rounded-(--r-media) bg-muted/60 px-4 py-3">
            <p className="text-sm font-semibold">House rules</p>
            <p className="mt-1 text-[13.5px] leading-[1.55] whitespace-pre-line">{rules}</p>
          </div>
        )}

        {trial && (
          <p className="mt-5 border-t pt-3 text-[12.5px] text-muted-foreground">
            Want your own page too?{" "}
            <a href={trial} className="underline underline-offset-2 hover:text-foreground">
              Publik is €9 a month. Try it free for 14 days →
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
