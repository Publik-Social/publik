"use client";

import { useSyncExternalStore } from "react";

/**
 * "New since Tuesday" (groups phase 2): a thin blue line in the group's
 * conversations where the ones you've already seen begin. Each browser
 * remembers when it last opened the group (nothing is sent anywhere); the
 * time is read once per visit, so the line stays put while you read and
 * moves on next time.
 */
const key = (groupId: string) => `publik:group-seen:${groupId}`;

function baseline(groupId: string): string | null {
  try {
    const held = sessionStorage.getItem(key(groupId));
    if (held != null) return held || null;
    const last = localStorage.getItem(key(groupId));
    sessionStorage.setItem(key(groupId), last ?? "");
    localStorage.setItem(key(groupId), new Date().toISOString());
    return last;
  } catch {
    return null; // storage switched off: no line
  }
}

const noSubscribe = () => () => {};

function useSeen(groupId: string): string | null {
  return useSyncExternalStore(noSubscribe, () => baseline(groupId), () => null);
}

/** "Tuesday", "earlier today", "3 December" */
export function sinceLabel(seen: string, now = Date.now()): string {
  const at = new Date(seen);
  const today = new Date(now);
  if (at.toDateString() === today.toDateString()) return "earlier today";
  const days = (now - at.getTime()) / 86_400_000;
  if (days < 6) return at.toLocaleDateString("en-GB", { weekday: "long" });
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

/**
 * Put one before each thread. It shows only on the first thread you've seen
 * before, when something newer sits above it (pinned threads don't count).
 */
export function NewSince({ groupId, at, above }: { groupId: string; at: string; above: string | null }) {
  const seen = useSeen(groupId);
  if (!seen || !above || above <= seen || at > seen) return null;
  return (
    <div role="separator" aria-label={`New since ${sinceLabel(seen)}`} className="flex items-center gap-3 pt-5 pb-1">
      <span className="h-px flex-1 bg-highlight/50" />
      <span className="font-mono text-[11px] tracking-[0.08em] text-highlight uppercase">New since {sinceLabel(seen)}</span>
      <span className="h-px flex-1 bg-highlight/50" />
    </div>
  );
}
