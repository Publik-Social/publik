"use client";

import Link from "next/link";
import { useState } from "react";
import { confirmEssaysAction, leaveEssaysAction } from "@/app/actions";
import { Button, buttonVariants } from "@/components/ui/button";

type State = "ask" | "busy" | "done" | "unknown" | "failed";

/**
 * The two pages behind links in emails. Both take a press of the button:
 * mail scanners open links before people do, some in a real browser, and
 * must not confirm for someone a bot signed up.
 */
export function EmailNotice({ kind, token, name }: { kind: "confirm" | "leave"; token: string; name: string }) {
  const [state, setState] = useState<State>("ask");

  const run = async () => {
    setState("busy");
    try {
      setState((await (kind === "confirm" ? confirmEssaysAction(token) : leaveEssaysAction(token))) ? "done" : "unknown");
    } catch {
      setState("failed");
    }
  };

  const copy =
    state === "failed"
      ? { title: "That didn’t work.", text: "Something went wrong on our side. Try again in a moment." }
      : kind === "confirm"
        ? {
            ask: { title: "One last step.", text: `Press the button to get ${name}’s essays by email. If you didn’t ask for them, close this page and you won’t get any.` },
            busy: { title: "One last step.", text: "One moment…" },
            done: { title: "You’re on the list.", text: `New essays from ${name} will come to your inbox. Every email has a link to unsubscribe.` },
            unknown: { title: "This link is too old.", text: "Links work for a week. Sign up again on the page and you’ll get a new one." },
          }[state]
        : {
            ask: { title: "Unsubscribe?", text: `You won’t get ${name}’s essays by email any more, and your address is deleted.` },
            busy: { title: "Unsubscribe?", text: "One moment…" },
            done: { title: "You’re unsubscribed.", text: "Your address is deleted. You can sign up again any time." },
            unknown: { title: "This link doesn’t work.", text: "Open the unsubscribe link in the newest email you got, or check that the whole address was copied." },
          }[state];

  return (
    <div role="status" className="surface flex w-full max-w-md flex-col items-start gap-3 p-7">
      <h1 className="font-serif text-[34px] leading-[1.05] tracking-[-0.022em]">{copy.title}</h1>
      <p className="font-serif text-[18px] leading-[1.45] text-ink-2">{copy.text}</p>
      <div className="mt-2 flex gap-2">
        {(state === "failed" || state === "ask" || state === "busy") && (
          <Button disabled={state === "busy"} onClick={() => void run()}>
            {state === "failed" ? "Try again" : kind === "confirm" ? "Yes, sign me up" : "Unsubscribe"}
          </Button>
        )}
        <Link href="/" className={buttonVariants({ variant: "secondary" })}>
          Go to {name}&rsquo;s page
        </Link>
      </div>
    </div>
  );
}
