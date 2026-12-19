"use client";

import { AppHeader, type Me } from "@/components/app-header";

/**
 * The split home: other people left, your home right (2026-12-18). Desktop
 * shows both panes full-height; phones switch with the tab bar — CSS-only
 * (radio + labels, no hydration needed), which fixes its dead taps on iOS.
 */
export function SplitHome({
  handle,
  me,
  unread,
  activity = 0,
  authed = false,
  initialPane = "following",
  following,
  own,
}: {
  handle: string;
  me?: Me;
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
      <AppHeader handle={handle} me={me} unread={unread} activity={activity} authed={authed} panes />
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:overflow-hidden">
        <section
          aria-label="People you follow"
          data-pane="following"
          className="pane-scroll lg:block lg:h-full lg:overflow-y-auto lg:border-r"
        >
          <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
            <PaneTitle title="Following" />
            {following}
          </div>
        </section>
        <section
          aria-label="Your home"
          data-pane="own"
          className="pane-scroll lg:block lg:h-full lg:overflow-y-auto"
        >
          <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
            {own}
          </div>
        </section>
      </div>
    </>
  );
}

/** A section head set like a magazine department: display serif over an ink rule. */
function PaneTitle({ title }: { title: string }) {
  return (
    <div className="border-b border-foreground pt-1 pb-3">
      <h1 className="font-display text-[34px] leading-none tracking-[-0.022em]">{title}</h1>
    </div>
  );
}
