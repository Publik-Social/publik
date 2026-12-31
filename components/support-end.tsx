"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { endSupportAction } from "@/app/support/actions";
import { Button } from "@/components/ui/button";

type How = "cancel" | "withdraw";

/** Cancel, or change your mind within 14 days. Each asks once more before it happens. */
export function SupportEnd({ token, canCancel, regret, back }: { token: string; canCancel: boolean; regret: string | null; back: string }) {
  const [asking, setAsking] = useState<How | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const run = (how: How) =>
    start(async () => {
      const result = await endSupportAction(token, how).catch(() => "failed" as const);
      if (result === "ok") setAsking(null);
      setProblem(
        result === "failed" ? "That didn’t work, and nothing has changed. Try again in a few minutes." : result === "gone" ? "This can’t be changed here any more." : null,
      );
      router.refresh();
    });

  if (asking) {
    return (
      <div className="mt-1 w-full rounded-2xl bg-muted p-4">
        <p className="text-[14.5px] leading-[1.5] text-ink-2">
          {asking === "cancel" ? "Nothing more will be charged. What you’ve paid isn’t returned." : `Your support ends now, and you get ${back} back.`}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={pending} onClick={() => run(asking)}>
            {pending ? "One moment…" : asking === "cancel" ? "Yes, cancel" : "Confirm withdrawal"}
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => setAsking(null)}>
            Go back
          </Button>
        </div>
        {problem && (
          <p role="alert" className="mt-3 text-[13.5px] font-medium text-destructive">
            {problem}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="mt-1 flex w-full flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {canCancel && (
          <Button variant="secondary" onClick={() => setAsking("cancel")}>
            Cancel support
          </Button>
        )}
        {regret && (
          <Button variant="secondary" onClick={() => setAsking("withdraw")}>
            Withdraw and get {back} back
          </Button>
        )}
      </div>
      {regret && <p className="text-[13.5px] leading-[1.45] text-muted-foreground">You can withdraw and get your money back until {regret}.</p>}
    </div>
  );
}
