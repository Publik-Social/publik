"use client";

import { Home, User } from "lucide-react";
import { AppHeader } from "@/components/app-header";

/**
 * The split home: other people left, your home right (2026-12-18). Desktop
 * shows both panes full-height; mobile toggles — CSS-only now (radio +
 * labels, no hydration needed), which fixes its dead taps on iOS.
 */
export function SplitHome({
  handle,
  unread,
  activity = 0,
  authed = false,
  initialPane = "following",
  following,
  own,
}: {
  handle: string;
  unread: number;
  activity?: number;
  authed?: boolean;
  /** which pane a phone shows first — "own" after filtering the archive, so the page doesn't jump back to Feed */
  initialPane?: "following" | "own";
  following: React.ReactNode;
  own: React.ReactNode;
}) {
  return (
    <>
      <input type="radio" name="pane" id="pane-following" defaultChecked={initialPane === "following"} className="sr-only" />
      <input type="radio" name="pane" id="pane-own" defaultChecked={initialPane === "own"} className="sr-only" />
      <AppHeader
        handle={handle}
        unread={unread}
        activity={activity}
        authed={authed}
        center={
          <nav aria-label="Choose pane" className="flex rounded-full bg-muted p-1 lg:hidden">
            <label
              htmlFor="pane-following"
              className="pane-tab flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-all"
            >
              <Home className="size-4" strokeWidth={2} />
              <span className="max-[420px]:sr-only">Feed</span>
            </label>
            <label
              htmlFor="pane-own"
              className="pane-tab flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-all"
            >
              <User className="size-4" strokeWidth={2} />
              <span className="max-[420px]:sr-only">Profile</span>
            </label>
          </nav>
        }
      />
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:overflow-hidden">
        <section
          aria-label="People you follow"
          data-pane="following"
          className="pane-scroll lg:block lg:h-full lg:overflow-y-auto lg:border-r"
        >
          <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
            <PaneTitle title="Feed" subtitle="People you follow" />
            {following}
          </div>
        </section>
        <section
          aria-label="Your home"
          data-pane="own"
          className="pane-scroll lg:block lg:h-full lg:overflow-y-auto"
        >
          <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
            <PaneTitle title="Profile" subtitle={handle} />
            {own}
          </div>
        </section>
      </div>
    </>
  );
}

function PaneTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="hidden items-baseline gap-2 px-1 lg:flex">
      <h1 className="text-xl font-bold tracking-tight">{title}</h1>
      <span className="truncate text-sm text-muted-foreground">{subtitle}</span>
    </div>
  );
}
