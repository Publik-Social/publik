"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { openByLinkAction, openByReceiptAction } from "@/app/support/actions";
import { buttonVariants } from "@/components/ui/button";

/**
 * Opens the essays in this browser, then goes to the one they came for:
 * from the link in the email, or straight after paying. It runs in the
 * browser, because mail scanners that open links must not use them up.
 */
export function ReadingDoor({ by, token, slug, first }: { by: "link" | "receipt"; token: string; slug?: string; first: string }) {
  const [state, setState] = useState<"busy" | "old" | "failed">("busy");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (by === "link" ? openByLinkAction(token) : openByReceiptAction(token, slug ?? null)).then(
      // not a step to come back to: the back button would only open it again
      (to) => (to ? window.location.replace(to) : setState("old")),
      () => setState("failed"),
    );
  }, [by, token, slug]);

  if (by === "receipt") {
    return state === "busy" ? (
      <p role="status" className="font-serif text-[18px] leading-[1.45] text-ink-2">
        Opening the essay…
      </p>
    ) : (
      <Link href={`/a/${slug}`} className={buttonVariants({ className: "mt-2" })}>
        Back to the essay
      </Link>
    );
  }
  const copy = {
    busy: { title: "One moment…", text: "Opening the essays." },
    old: { title: "This link is used up.", text: "Links work once, for 15 minutes. Ask for a new one under any essay for supporters." },
    failed: { title: "That didn’t work.", text: "Something went wrong on our side. Reload the page to try again." },
  }[state];
  return (
    <div role="status" className="surface flex w-full max-w-md flex-col items-start gap-3 p-7">
      <h1 className="font-serif text-[34px] leading-[1.05] tracking-[-0.022em]">{copy.title}</h1>
      <p className="font-serif text-[18px] leading-[1.45] text-ink-2">{copy.text}</p>
      {state !== "busy" && (
        <Link href="/?kind=article" className={buttonVariants({ variant: "secondary", className: "mt-2" })}>
          See {first}&rsquo;s essays
        </Link>
      )}
    </div>
  );
}
