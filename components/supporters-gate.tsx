"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { askReadingLinkAction } from "@/app/support/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERRORS = {
  address: "That doesn’t look like an email address.",
  wait: "Too many tries just now. Wait an hour, then try again.",
  failed: "That didn’t work. Try again in a moment.",
};

/** Where the opening ends, for everyone who doesn't support her: how to read on. */
export function SupportersGate({
  first,
  slug,
  from,
  byEmail,
}: {
  first: string;
  slug: string;
  /** the lowest amount, "€3"; null while she takes no new supporters, and then the follow box below is the way on */
  from: string | null;
  /** she sends essays by email */
  byEmail: boolean;
}) {
  const [step, setStep] = useState<"closed" | "ask" | "sent">("closed");
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);
  const [pending, start] = useTransition();
  return (
    <section id="rest" aria-labelledby="gate-title" className="mt-7 scroll-mt-24 rounded-(--r-panel) border bg-card px-[22px] py-6 sm:px-8 sm:py-7">
      <h2 id="gate-title" className="headline font-serif text-[30px] leading-[1.05] tracking-[-0.022em] sm:text-[34px]">
        The rest is for supporters.
      </h2>
      <p className="mt-3 font-serif text-[18px] leading-[1.45] text-pretty text-ink-2">
        {from
          ? `Support ${first} from ${from} a month and read this and every other essay. Cancel any time.`
          : byEmail
            ? `You can still get ${first}’s next essays by email, for free.`
            : `You can still follow ${first}, and get new essays and notes wherever you like to read.`}
      </p>
      {from ? (
        <Link href={`/support?from=${encodeURIComponent(slug)}`} className={buttonVariants({ className: "mt-5 max-sm:h-11" })}>
          Support {first}
        </Link>
      ) : (
        <a href="#follow" className={buttonVariants({ className: "mt-5 max-sm:h-11" })}>
          {byEmail ? "Sign up by email" : `Follow ${first}`}
        </a>
      )}
      {step === "sent" ? (
        <p role="status" className="mt-5 text-[14px] leading-[1.5] text-ink-2">
          If {email.trim()} supports {first}, a link is on its way there. It works for 15 minutes.{" "}
          <button type="button" onClick={() => setStep("ask")} className="font-medium text-foreground underline underline-offset-4">
            Try another address
          </button>
        </p>
      ) : step === "closed" ? (
        <p className="mt-5 text-[14px] text-ink-2">
          Already a supporter?{" "}
          <button type="button" onClick={() => setStep("ask")} className="font-medium text-foreground underline underline-offset-4">
            Get a sign-in link
          </button>
        </p>
      ) : (
        <form
          noValidate
          className="mt-5 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const result = await askReadingLinkAction(email, slug, trap).catch(() => "failed" as const);
              if (result === "ok") setStep("sent");
              else setError(result);
            });
          }}
        >
          <label htmlFor="gate-email" className="text-[14px] font-medium">
            The email address you support {first} with
          </label>
          <div className="flex gap-2 max-sm:flex-col">
            <Input
              id="gate-email"
              type="email"
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="you@example.com"
              aria-invalid={error === "address" || undefined}
              aria-describedby="gate-note"
              className="sm:max-w-[320px]"
            />
            <Button type="submit" variant="secondary" size="lg" disabled={pending}>
              {pending ? "One moment…" : "Email me a link"}
            </Button>
          </div>
          {/* people never see or reach this one; bots fill it in */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} className="absolute -left-[9999px] size-px opacity-0" />
          <p id="gate-note" role={error ? "alert" : undefined} className={`text-[13px] ${error ? "font-medium text-destructive" : "text-muted-foreground"}`}>
            {error ? ERRORS[error] : "No password. We email you a link, and you stay signed in here for 90 days."}
          </p>
        </form>
      )}
    </section>
  );
}
