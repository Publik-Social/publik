"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

/** Listen in the app a person already uses: Apple Podcasts opens the feed, the others take its address. */
export function PodcastAppButton({ feed, show, size = "lg" }: { feed: string; show: string; size?: "default" | "lg" }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(feed).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      },
      () => {},
    );
  return (
    <>
      <Button type="button" size={size} variant="secondary" onClick={() => dialog.current?.showModal()}>
        Use your podcast app
      </Button>
      <dialog
        ref={dialog}
        aria-label={`Listen to ${show} in your podcast app`}
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className="m-auto w-[min(94vw,460px)] rounded-(--r-panel) bg-background p-0 text-foreground shadow-2xl ring-1 ring-border backdrop:bg-black/40 max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
      >
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-serif text-[25px] leading-[1.12] tracking-[-0.018em]">Listen in your podcast app</h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="-mt-1 -mr-1 flex size-[38px] shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
              <X className="size-5" />
            </button>
          </div>
          <p className="mt-2 text-[15px] text-ink-2">Copy this address, then look for “Add by URL” or “Follow a show by URL” in your app. New episodes arrive there by themselves.</p>
          <p className="mt-3 rounded-lg bg-muted px-3 py-2.5 font-mono text-[13px] break-all select-all">{feed}</p>
          <div className="mt-3.5 flex flex-wrap gap-2">
            <Button type="button" onClick={copy}>
              {copied ? "Copied" : "Copy address"}
            </Button>
            <a href={feed.replace(/^https?:/, "podcast:")} className={buttonVariants({ variant: "secondary" })}>
              Open in Apple Podcasts
            </a>
          </div>
          <p className="mt-3 text-[13px] text-muted-foreground">Spotify doesn’t take addresses. There you search for the show, once it is listed.</p>
        </div>
      </dialog>
    </>
  );
}
