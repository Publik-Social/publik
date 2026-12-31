"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, Copy, X } from "lucide-react";
import { joinFromAppAction, signInToJoinAction } from "@/app/groups/actions";
import { askByEmailAction } from "@/app/groups/by-email-actions";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";

export type JoinOutcome = "joined" | "requested";
export type JoinProblem = "server" | "unsupported" | "expired" | "denied" | "failed";

const PROBLEMS: Record<JoinProblem, string> = {
  server: "That doesn’t look like a server. It looks like mastodon.social, or your full username.",
  unsupported: "Your server doesn’t offer signing in from here. Use “Another app” below instead.",
  expired: "That took a little too long. Try again.",
  denied: "You didn’t allow it on your server, so nothing happened.",
  failed: "Your server couldn’t follow the group. Try again, or use “Another app” below.",
};

/**
 * Joining a group. The warm
 * panel on the page opens a sheet: a name and an email first, which is enough
 * (lib/groups-by-email). Under it, for people on Publik or Mastodon, signing in
 * there (their own server follows the group for them), then "Another app?" with
 * the address to follow by hand. The rules come along, and on hosted copies one quiet
 * line about Publik.
 */
export function JoinBox({
  groupId,
  name,
  host,
  byEmail,
  signIn = false,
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
  /** the host's first name */
  host: string;
  /** an email is enough: this Publik can send them */
  byEmail: boolean;
  /** here from an email, but not signed in on this device */
  signIn?: boolean;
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
  const [open, setOpen] = useState<"join" | "member" | null>(problem != null ? "join" : null);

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

  if (signIn && byEmail)
    return (
      <section aria-label="Sign in" className="rounded-(--r-panel) bg-warm p-5 sm:p-6">
        <h2 className="font-display text-[26px] leading-tight italic">Already a member?</h2>
        <p className="mt-1 mb-4 text-[14.5px] leading-[1.5] text-ink-2">Get a link by email, and you&rsquo;re in here too.</p>
        <EmailForm groupId={groupId} name={name} host={host} ask={approve} signingIn />
      </section>
    );

  return (
    <>
      <section aria-label={`Join ${name}`} className="rounded-(--r-panel) bg-warm p-5 sm:p-6">
        <h2 className="font-display text-[26px] leading-tight italic">Pull up a chair.</h2>
        <p className="mt-1 text-[14.5px] leading-[1.5] text-ink-2">
          {membersOnly
            ? `Ask to join ${name} free${byEmail ? ". An email is enough" : ", from the app you already use"}. The host lets each new member in, and only members can read it.`
            : `Join ${name} free${byEmail ? ". An email is enough." : ", from the app you already use: Publik, Mastodon and most others work."} You can read along without joining.${approve ? " The host lets each new member in." : ""}`}
        </p>
        <Button type="button" size="lg" className="mt-4 w-full sm:w-auto" onClick={() => setOpen("join")}>
          {membersOnly || approve ? "Ask to join" : "Join"}
        </Button>
        {byEmail && (
          <p className="mt-3 text-[13.5px] text-ink-2">
            Already a member?{" "}
            <button type="button" onClick={() => setOpen("member")} className="font-medium underline underline-offset-4">
              Get a link
            </button>
          </p>
        )}
      </section>
      {open && (
        <JoinSheet
          groupId={groupId}
          name={name}
          host={host}
          byEmail={byEmail}
          ask={membersOnly || approve}
          handle={handle}
          membersOnly={membersOnly}
          rules={rules}
          trial={trial}
          problem={problem}
          member={open === "member"}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function JoinSheet({
  groupId,
  name,
  host,
  byEmail,
  ask,
  handle,
  membersOnly,
  rules,
  trial,
  problem,
  member,
  onClose,
}: {
  groupId: string;
  name: string;
  host: string;
  byEmail: boolean;
  ask: boolean;
  handle: string;
  membersOnly: boolean;
  rules: string;
  trial: string | null;
  problem: JoinProblem | null;
  /** only signing in again */
  member: boolean;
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
    if (!byEmail) field.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [onClose, byEmail]);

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
          {member ? (
            `Back to ${name}.`
          ) : (
            <>
              {ask ? `Ask to join ${name}.` : `Join ${name}.`} <span className="italic">It’s free.</span>
            </>
          )}
        </h2>

        {byEmail && (
          <div className="mt-5">
            <EmailForm groupId={groupId} name={name} host={host} ask={ask} signingIn={member} />
          </div>
        )}

        <Apart folded={byEmail} open={problem != null}>
        <form
          className={`${byEmail ? "mt-4" : "mt-5"} flex flex-col gap-2`}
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
              Your full username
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
              {otherError === "address" ? "That doesn't look like a full username. It looks like you@yourserver.social." : "Couldn't reach your server. Copy the group's address instead."}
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
        </Apart>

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

/** Joining from an account someone already has: folded away where an email is enough. */
function Apart({ folded, open, children }: { folded: boolean; open: boolean; children: ReactNode }) {
  if (!folded) return children;
  return (
    <details className="group/apart mt-5 border-t pt-4" open={open}>
      <summary className="cursor-pointer list-none text-[14.5px] font-medium">
        On Publik or Mastodon? <span className="text-muted-foreground group-open/apart:hidden">Join from there</span>
      </summary>
      {children}
    </details>
  );
}

type EmailProblem = Extract<Awaited<ReturnType<typeof askByEmailAction>>, { error: string }>["error"] | "failed";
const EMAIL_PROBLEMS: Record<EmailProblem, string> = {
  off: "Joining with an email isn’t possible right now.",
  closed: "The group isn’t taking new members right now.",
  name: "Write your name, so the others know who you are.",
  email: "That doesn’t look like an email address.",
  nomail: "That address can’t get email. Is it spelled right?",
  wait: "That was a lot of tries. Wait an hour, then try again.",
  unsent: "The email didn’t go. Try again in a moment.",
  failed: "That didn’t work. Check your connection and try again.",
};

/** A name and an email to join, or only the email for a member on a new device. */
function EmailForm({ groupId, name, host, ask, signingIn = false }: { groupId: string; name: string; host: string; /** the host lets people in */ ask: boolean; signingIn?: boolean }) {
  const [member, setMember] = useState(signingIn);
  const [who, setWho] = useState("");
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<EmailProblem | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const top = useRef<HTMLInputElement>(null);
  useEffect(() => top.current?.focus({ preventScroll: true }), [member]);

  if (sent)
    return (
      <div role="status">
        <p className="font-display text-[22px] leading-tight italic">Check your email.</p>
        <p className="mt-1.5 text-[14.5px] leading-[1.5] break-words text-ink-2">
          {member ? `If ${sent} is a member of ${name}, a link is on its way there.` : `A link is on its way to ${sent}. Press the button in it to ${ask ? "send your request" : "join"}.`} It works for a day.
        </p>
        <button type="button" onClick={() => setSent(null)} className="mt-3 text-[13.5px] font-medium underline underline-offset-4">
          Use another address
        </button>
      </div>
    );

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setProblem(null);
        start(async () => {
          const res = await askByEmailAction(groupId, { name: who, email, signIn: member }).catch(() => ({ error: "failed" as const }));
          if ("error" in res) setProblem(res.error);
          else setSent(email.trim());
        });
      }}
    >
      {!member && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="join-name" className="text-sm font-medium">
            Your name
          </label>
          <input ref={top} id="join-name" value={who} onChange={(e) => setWho(e.target.value)} maxLength={60} autoComplete="name" aria-invalid={problem === "name"} className={`${fieldClass} h-11 px-3.5`} />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="join-email" className="text-sm font-medium">
          Your email
        </label>
        <input
          ref={member ? top : undefined}
          id="join-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={problem === "email" || problem === "nomail"}
          className={`${fieldClass} h-11 px-3.5`}
        />
      </div>
      {problem && (
        <p role="alert" className="text-[13px] font-medium text-destructive">
          {EMAIL_PROBLEMS[problem]}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "One moment…" : member ? "Email me a link" : ask ? "Ask to join" : "Join"}
      </Button>
      {!member && <p className="text-[13px] leading-[1.5] text-muted-foreground">{host} sees your name and email. Members see only your name.</p>}
      <p className="text-[13.5px] text-ink-2">
        {member ? "Not a member yet?" : "Already a member?"}{" "}
        <button
          type="button"
          onClick={() => {
            setProblem(null);
            setMember((m) => !m);
          }}
          className="font-medium underline underline-offset-4"
        >
          {member ? "Join with your name and email" : "Get a link"}
        </button>
      </p>
    </form>
  );
}
