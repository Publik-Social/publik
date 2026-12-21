"use client";

import { AppHeader, type Me } from "@/components/app-header";
import { Today } from "@/components/today";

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
  followingMeta,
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
  /** right side of the Following head: "186 people · 9 new" */
  followingMeta?: React.ReactNode;
}) {
  return (
    <>
      <input type="radio" name="pane" id="pane-following" defaultChecked={initialPane === "following"} className="sr-only" />
      <input type="radio" name="pane" id="pane-own" defaultChecked={initialPane === "own"} className="sr-only" />
      <AppHeader handle={handle} me={me} unread={unread} activity={activity} authed={authed} panes folio={{ section: <Today /> }} />
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.18fr)] lg:overflow-hidden">
        <section
          aria-label="People you follow"
          data-pane="following"
          className="pane-scroll lg:block lg:h-full lg:overflow-y-auto lg:border-r"
        >
          <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-4 pt-4 pb-20 sm:px-6 lg:max-w-none lg:px-9 lg:pt-[30px]">
            <PaneTitle title="Following" aside={followingMeta} />
            {following}
          </div>
        </section>
        <section
          aria-label="Your home"
          data-pane="own"
          className="pane-scroll lg:block lg:h-full lg:overflow-y-auto"
        >
          <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-4 pt-4 pb-20 sm:px-6 lg:max-w-none lg:px-9 lg:pt-[30px]">
            {own}
          </div>
        </section>
      </div>
    </>
  );
}

/** A section head set like a magazine department: display serif over an ink rule (desktop; phones have the tab bar). */
function PaneTitle({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    // phones: the tab bar names the pane, so only the aside stays (it opens the People sheet)
    <div
      className={`flex items-baseline justify-between gap-4 lg:border-b lg:border-foreground lg:pb-3 ${aside ? "max-lg:-mb-2 max-lg:justify-end" : "max-lg:hidden"}`}
    >
      <h1 className="font-display text-[32px] leading-none tracking-[-0.022em] max-lg:hidden">{title}</h1>
      {aside && <span className="flex items-center font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase tabular-nums">{aside}</span>}
    </div>
  );
}
