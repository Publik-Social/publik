"use client";

import { useState, useTransition } from "react";
import { askForMonthAction } from "@/app/month/actions";
import { Button } from "@/components/ui/button";
import { fieldShellClass } from "@/components/ui/input";
import type { MonthAnswer } from "@/lib/support/months";

const SAID: Partial<Record<MonthAnswer, string>> = {
  address: "That doesn’t look like an email address.",
  nomail: "That address can’t get email. Check the part after the @.",
  taken: "This month has been started already.",
  wait: "That’s a lot in a short time. Try again in a while.",
  failed: "That didn’t work. Try again in a moment.",
};

export function StartMonth({ token }: { token: string }) {
  const [email, setEmail] = useState("");
  const [answer, setAnswer] = useState<MonthAnswer | null>(null);
  const [busy, start] = useTransition();
  if (answer === "check") {
    return (
      <p role="status" className="mt-7 font-serif text-[19px] leading-[1.45]">
        Check your email. We sent a button to {email}, and your month starts when you press it.
      </p>
    );
  }
  return (
    <form
      className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setAnswer(await askForMonthAction(token, email).catch((): MonthAnswer => "failed")));
      }}
    >
      <div className={`flex h-[60px] items-center gap-1.5 rounded-[18px]! pr-[7px] pl-5 ${fieldShellClass}`}>
        <input type="email" autoComplete="email" aria-label="Your email address" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground" />
        <Button type="submit" size="lg" className="h-[46px] px-5" disabled={busy || !email.trim()}>
          {busy ? "One moment…" : "Start my month"}
        </Button>
      </div>
      {answer && SAID[answer] && (
        <p role="alert" className="text-[13.5px] text-destructive">
          {SAID[answer]}
        </p>
      )}
    </form>
  );
}
