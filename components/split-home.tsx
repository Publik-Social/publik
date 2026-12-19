"use client";

import Link from "next/link";
import { AppHeader } from "@/components/app-header";

/**
 * The split home: other people left, your home right (2026-12-18). Desktop
 * shows both panes full-height; mobile toggles — CSS-only now (radio +
 * labels, no hydration needed), which fixes its dead taps on iOS.
 */
export function SplitHome({
  handle,
  unread,
  authed = false,
  following,
  own,
}: {
  handle: string;
  unread: number;
  authed?: boolean;
  following: React.ReactNode;
  own: React.ReactNode;
}) {
  return (
    <>
      <input type="radio" name="pane" id="pane-following" defaultChecked className="peer/f sr-only" />
      <input type="radio" name="pane" id="pane-own" className="peer/m sr-only" />
      <AppHeader
        handle={handle}
        unread={unread}
        authed={authed}
        center={
          <nav aria-label="Choose pane" className="flex gap-1 lg:hidden">
            <label
              htmlFor="pane-following"
              className="flex h-9 w-14 cursor-pointer items-center justify-center border text-sm leading-none peer-checked/f:border-foreground peer-checked/f:bg-foreground peer-checked/f:text-background"
            >
              ≡
            </label>
            <label
              htmlFor="pane-own"
              className="flex h-9 w-14 cursor-pointer items-center justify-center border text-sm leading-none peer-checked/m:border-foreground peer-checked/m:bg-foreground peer-checked/m:text-background"
            >
              @
            </label>
          </nav>
        }
      />
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:overflow-hidden">
        <section
          aria-label="People you follow"
          data-pane="following"
          className="max-lg:hidden max-lg:peer-checked/f:flex lg:flex lg:h-full lg:overflow-y-auto flex-col gap-5 border-b px-5 py-6 lg:border-b-0 lg:border-r"
        >
          {following}
        </section>
        <section
          aria-label="Your home"
          data-pane="own"
          className="max-lg:hidden max-lg:peer-checked/m:flex lg:flex lg:h-full lg:overflow-y-auto flex-col gap-5 px-5 py-6"
        >
          {own}
        </section>
      </div>
    </>
  );
}
