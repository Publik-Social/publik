"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { FirstPostOut } from "@/lib/first-post";

/**
 * Above her first post, right after it's out: that it's there, and one thing
 * to do next. Said once: a reload doesn't repeat it.
 */
export function FirstPostCard({ post, origin }: { post: FirstPostOut; origin: string }) {
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    // the panes are switched by radios (components/split-home); she may have posted from the feed's
    const own = document.getElementById("pane-own") as HTMLInputElement | null;
    if (own) own.checked = true;
    window.scrollTo(0, 0);
    window.history.replaceState(null, "", "/?pane=own");
  }, []);
  if (!open) return null;

  // a followers-only post can't be opened by anyone else, so then it's her page she sends
  const url = post.public ? `${origin}/posts/${post.id}` : origin;
  const text = post.public
    ? "Send it to one person who’d like to hear from you."
    : post.followed
      ? "Your followers can see it. Send your page to someone who’d like to follow you."
      : "Only you can see it until someone follows you. Send your page to one person who’d like to.";

  const send = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {}
  };

  return (
    <section aria-label="Your first post" className="rounded-(--r-panel) border bg-card p-5">
      <h2 className="font-serif text-[21px] leading-tight">Your first post is up.</h2>
      <p className="mt-1 text-[14px] text-muted-foreground">{text}</p>
      <div className="mt-4 flex gap-2">
        <Button type="button" onClick={send}>
          {copied ? "Link copied" : post.public ? "Send the link" : "Send your page"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
          {copied ? "Done" : "Not now"}
        </Button>
      </div>
    </section>
  );
}
