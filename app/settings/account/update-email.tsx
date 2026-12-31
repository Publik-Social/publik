"use client";

import { useState, useTransition } from "react";
import { startUpdateEmailsAction, stopUpdateEmailsAction, type UpdateEmailResult } from "@/app/settings/account/actions";
import { Row } from "@/components/setting-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PROBLEMS: Record<Exclude<UpdateEmailResult, "ok">, string> = {
  to: "That doesn’t look like an email address.",
  failed: "The email couldn’t be sent, so this is still off. Check your email service under Features, or try again in a few minutes.",
};

/** An email when a security fix is out: off, the address asked for, or on. */
export function UpdateEmail({ to, suggest }: { to: string | null; suggest: string }) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<UpdateEmailResult | null>(null);
  const [pending, start] = useTransition();
  const bad = problem && problem !== "ok" ? PROBLEMS[problem] : null;

  if (to)
    return (
      <Row title="Email about security fixes" help={`On. It goes to ${to}, only when a security fix is out.`}>
        <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => start(() => stopUpdateEmailsAction())}>
          Turn off
        </Button>
      </Row>
    );
  return (
    <div>
      <Row title="Email about security fixes" help="Get an email when a new version closes a security hole. Not for other versions.">
        {!asking && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setAsking(true)}>
            Turn on
          </Button>
        )}
      </Row>
      {asking && (
        <form
          noValidate
          className="grid max-w-[440px] gap-1.5 pb-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            const address = String(new FormData(e.currentTarget).get("to") ?? "");
            start(async () => {
              const result = await startUpdateEmailsAction(address).catch(() => "failed" as const);
              setProblem(result);
              if (result === "ok") setAsking(false);
            });
          }}
        >
          <Label htmlFor="update-email">Your own email address</Label>
          <div className="flex gap-2">
            <Input id="update-email" name="to" type="email" autoComplete="email" autoFocus defaultValue={suggest} placeholder="you@example.com" aria-invalid={problem === "to" || undefined} aria-describedby="update-email-note" />
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Sending…" : "Turn on"}
            </Button>
          </div>
          <p id="update-email-note" role={bad ? "alert" : undefined} className={`text-xs ${bad ? "font-medium text-destructive" : "text-muted-foreground"}`}>
            {bad ?? "We send a first email there now, to see that it arrives."}
          </p>
        </form>
      )}
    </div>
  );
}
