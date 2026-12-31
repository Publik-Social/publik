"use client";

import Link from "next/link";
import { useState } from "react";
import { confirmCommentAction, confirmLineAction, noMoreAction } from "@/app/a/actions";
import { confirmIntroductionAction } from "@/app/introduce/actions";
import { startMonthAction } from "@/app/month/actions";
import { Button, buttonVariants } from "@/components/ui/button";

type Said = { title: string; text: string; button?: string; href?: string; label?: string };

const FAILED: Said = { title: "That didn’t work.", text: "Something went wrong on our side. Try again in a moment.", button: "Try again" };
const OLD: Said = { title: "This link is too old.", text: "Links work for a week. Open the essay and write it again." };

/** Each takes a press: mail scanners open links before people do. */
const KINDS: Record<"comment" | "send" | "no-more" | "introduce" | "month", { ask: (name: string) => Said; run: (token: string) => Promise<Said> }> = {
  comment: {
    ask: () => ({ title: "One press, and it’s posted.", text: "If you didn’t write a comment, close this page and nothing happens.", button: "Post my comment" }),
    run: async (token) => {
      const done = await confirmCommentAction(token);
      if (!done) return OLD;
      return done.state === "shown"
        ? { title: "It’s posted.", text: "You can comment from this browser without the email from now on.", href: done.href, label: "See it" }
        : { title: "Thank you.", text: "The writer reads a person’s first comment before it shows. After that, yours show at once.", href: done.href, label: "Back to the essay" };
    },
  },
  send: {
    ask: () => ({ title: "One press, and it’s on its way.", text: "If you didn’t ask to send anything, close this page and nothing happens.", button: "Send it" }),
    run: async (token) => {
      const done = await confirmLineAction(token);
      if (done === "failed") return FAILED;
      return done ? { title: "It’s on its way.", text: "Your friend’s answer comes straight to your own inbox.", href: done.href, label: "Back to the essay" } : OLD;
    },
  },
  introduce: {
    ask: (name) => ({ title: "One press, and it’s with the writer.", text: `If you didn’t write anything about ${name}, close this page and nothing happens.`, button: "Send it in" }),
    run: async (token) => ((await confirmIntroductionAction(token)) ? { title: "Thank you.", text: "The writer reads it first. When it’s up, you get an email with a page to send to friends." } : { ...OLD, text: "Links work for a week. Write it again, and you get a new one." }),
  },
  month: {
    ask: (name) => ({ title: "Start your month.", text: `Everything ${name} writes for supporters is open to you for a month. It ends by itself.`, button: "Start my month" }),
    run: async (token) => {
      const done = await startMonthAction(token);
      if (done === "had") return { title: "You’ve had this already.", text: "This address can read everything, or has had its month. Give the link back, so somebody else can use it." };
      if (!done) return { title: "This link doesn’t work any more.", text: "Open the page your friend sent you and ask for a new one." };
      return { title: "It’s open.", text: `You can read everything in this browser until ${new Date(done.until).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}.`, href: "/?kind=article", label: "Start reading" };
    },
  },
  "no-more": {
    ask: (name) => ({ title: "No more of these?", text: `Press the button, and this address gets no more letters from ${name}’s readers, and no emails about comments.`, button: "Stop them" }),
    run: async (token) => ((await noMoreAction(token)) ? { title: "No more of these.", text: "Your address isn’t kept, only a mark that can’t be turned back into it." } : { title: "This link doesn’t work.", text: "Open the link in the newest email you got, or check that the whole address was copied." }),
  },
};

export function LetterButton({ kind, token, name }: { kind: keyof typeof KINDS; token: string; name: string }) {
  const [said, setSaid] = useState<Said>(() => KINDS[kind].ask(name));
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setSaid(await KINDS[kind].run(token).catch(() => FAILED));
    setBusy(false);
  };
  return (
    <div role="status" className="surface flex w-full max-w-md flex-col items-start gap-3 p-7">
      <h1 className="font-serif text-[34px] leading-[1.05] tracking-[-0.022em]">{said.title}</h1>
      <p className="font-serif text-[18px] leading-[1.45] text-ink-2">{said.text}</p>
      <div className="mt-2 flex gap-2">
        {said.button ? (
          <Button disabled={busy} onClick={() => void run()}>
            {said.button}
          </Button>
        ) : (
          <Link href={said.href ?? "/"} className={buttonVariants()}>
            {said.label ?? `Go to ${name}’s page`}
          </Link>
        )}
      </div>
    </div>
  );
}
