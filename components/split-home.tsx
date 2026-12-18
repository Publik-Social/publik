"use client";

import { useState } from "react";
import Link from "next/link";

/**
 * The split home (flow-first, 2026-12-18): other people on the left, your own
 * home on the right. Desktop shows both panes full-height with their own
 * scroll; mobile toggles between them with the two icons in the header.
 * The panes are server-rendered children — this shell only handles layout.
 */
export function SplitHome({
  handle,
  unread,
  following,
  own,
}: {
  handle: string;
  unread: number;
  following: React.ReactNode;
  own: React.ReactNode;
}) {
  const [pane, setPane] = useState<"following" | "own">("following");

  const toggleClass = (active: boolean) =>
    `h-8 w-14 border text-sm leading-none ${active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-accent"}`;

  return (
    <>
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Link href="/" className="font-semibold leading-none">
          publik
        </Link>
        <span className="hidden select-all text-xs text-muted-foreground sm:inline">
          {handle}
        </span>

        <nav aria-label="Choose pane" className="mx-auto flex gap-1 lg:hidden">
          <button
            type="button"
            aria-label="Other people's posts"
            aria-pressed={pane === "following"}
            onClick={() => setPane("following")}
            className={toggleClass(pane === "following")}
          >
            ≡
          </button>
          <button
            type="button"
            aria-label="Your own posts"
            aria-pressed={pane === "own"}
            onClick={() => setPane("own")}
            className={toggleClass(pane === "own")}
          >
            @
          </button>
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <Link
            href="/inbox"
            className="flex h-8 items-center gap-1.5 border px-2 text-sm leading-none hover:bg-accent"
            aria-label={`Inbox${unread > 0 ? `, ${unread} unread` : ""}`}
          >
            inbox
            {unread > 0 && (
              <span className="border px-1 text-[10px] leading-4">{unread}</span>
            )}
          </Link>
          <Link
            href="/compose"
            className="flex h-8 items-center border px-2 text-sm leading-none hover:bg-accent"
            aria-label="Full composer"
          >
            ✎
          </Link>
        </div>
      </header>

      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-2 lg:overflow-hidden">
        <section
          aria-label="People you follow"
          className={`flex-col gap-5 border-b px-5 py-6 lg:flex lg:h-full lg:overflow-y-auto lg:border-b-0 lg:border-r ${pane === "following" ? "flex" : "hidden"}`}
        >
          {following}
        </section>
        <section
          aria-label="Your home"
          className={`flex-col gap-5 px-5 py-6 lg:flex lg:h-full lg:overflow-y-auto ${pane === "own" ? "flex" : "hidden"}`}
        >
          {own}
        </section>
      </div>
    </>
  );
}
