"use client";

import { useTransition } from "react";
import { collectAction, type Collected } from "@/app/write/picks-actions";

const SAID: Record<Collected | "failed", string> = {
  added: "It’s waiting in your next newsletter.",
  already: "It’s already waiting in your next newsletter.",
  closed: "Only posts that everyone can see can go in a newsletter.",
  full: "You’ve collected as many as fit. Start a newsletter with them first.",
  failed: "Something went wrong. Try again.",
};

/** "Add to newsletter" in a post's menu: collects it, and says so. */
export function useCollect(say: (words: string, ok: boolean) => void): (what: { uri?: string; link?: string }) => void {
  const [, start] = useTransition();
  return (what) =>
    start(async () => {
      const r = await collectAction(what).catch(() => "failed" as const);
      say(SAID[r], r === "added" || r === "already");
    });
}
