"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { enterAction } from "@/app/groups/by-email-actions";
import { Button, buttonVariants } from "@/components/ui/button";

/** "Is this you, Johan?": one button, and nothing happens before it's pressed. */
export function EnterCard({ groupId, token, group, host, approve, who }: { groupId: string; token: string; group: string; host: string; approve: boolean; who: { first: string; email: string; known: boolean } | null }) {
  const [problem, setProblem] = useState<"gone" | "closed" | "failed" | null>(who ? null : "gone");
  const [pending, start] = useTransition();

  if (!who || problem === "gone" || problem === "closed")
    return (
      <div role="status">
        <h1 className="font-display text-[32px] leading-[1.08] tracking-[-0.02em]">{problem === "closed" ? "The group isn’t taking new members." : "This link doesn’t work any more."}</h1>
        <p className="mt-3 text-[15.5px] leading-[1.55] text-ink-2">{problem === "closed" ? "You can try again later." : "A link works once, for a day. You can get a new one on the group’s page."}</p>
        <Link href={`/groups/${groupId}?from=email`} className={buttonVariants({ size: "lg", className: "mt-5" })}>
          Go to {group}
        </Link>
      </div>
    );

  return (
    <div>
      <h1 className="font-display text-[32px] leading-[1.08] tracking-[-0.02em]">{who.known ? `Welcome, ${who.first}.` : `Is this you, ${who.first}?`}</h1>
      <p className="mt-3 text-[15.5px] leading-[1.55] break-words text-ink-2">
        {who.known ? `Sign in to ${group} as ${who.email}.` : `You asked to join ${group} with ${who.email}.`}
      </p>
      <Button
        type="button"
        size="lg"
        className="mt-5 w-full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setProblem(null);
            try {
              // on success it leads on to the group
              const done = await enterAction(groupId, token);
              if (done?.error) setProblem(done.error);
            } catch (error) {
              if (String((error as { digest?: string })?.digest ?? "").startsWith("NEXT_REDIRECT")) throw error;
              setProblem("failed");
            }
          })
        }
      >
        {pending ? "One moment…" : who.known ? "Open the group" : approve ? "Yes, ask to join" : "Yes, join"}
      </Button>
      {problem === "failed" && (
        <p role="alert" className="mt-3 text-[13.5px] font-medium text-destructive">
          That didn&rsquo;t work. Try again in a moment.
        </p>
      )}
      {!who.known && (
        <div className="mt-4 flex flex-col gap-2 text-[13.5px] leading-[1.5] text-muted-foreground">
          {approve && <p>{host} lets each person in. You&rsquo;ll get an email when you&rsquo;re in.</p>}
          <p>Wasn&rsquo;t you? Close this page and nothing happens.</p>
        </div>
      )}
    </div>
  );
}
