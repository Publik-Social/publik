"use client";

import { useState, useTransition } from "react";
import { sendTestEssayAction, type TestResult, type Trial } from "@/app/manage/email/design/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PROBLEMS: Record<Exclude<TestResult, "ok">, string> = {
  to: "That doesn’t look like an email address.",
  enough: "That’s all the tests for today. You can send more tomorrow.",
  limit: "There are no emails left this month.",
  failed: "The test couldn’t be sent. Try again in a few minutes.",
};

/** One copy to an address of hers. Not a form, since it also sits inside one. `what` is asked for when she sends. */
export function SendTestEmail({ to: first, what }: { to: string; what: () => Trial | null | Promise<Trial | null> }) {
  const [to, setTo] = useState(first);
  const [result, setResult] = useState<TestResult | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      setResult(null);
      const trial = await what();
      setResult(trial ? await sendTestEssayAction(to, trial).catch(() => "failed" as const) : "failed");
    });
  return (
    <div className="grid gap-1.5">
      <div className="flex gap-2">
        <Input
          type="email"
          size="md"
          aria-label="Where the test goes"
          placeholder="you@example.com"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setResult(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (!pending) send();
          }}
        />
        <Button type="button" variant="secondary" disabled={pending || !to.trim()} onClick={send}>
          {pending ? "Sending…" : "Send me a test"}
        </Button>
      </div>
      <p role="status" className={`text-xs ${result && result !== "ok" ? "font-medium text-destructive" : "text-muted-foreground"}`}>
        {result === "ok" ? "Sent. It can take a minute to arrive." : result ? PROBLEMS[result] : "A test counts as one of the month’s emails."}
      </p>
    </div>
  );
}
