"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { OPEN_PEOPLE } from "@/components/people-sheet";

/**
 * The People sheet's two lists: who she follows and who follows her.
 * Pill tabs, one list at a time (Anna 2026-12-21: followers were hard to
 * find behind the readers count alone).
 */
export function PeopleTabs({
  following,
  followers,
  followingCount,
  followersCount,
  initial = "following",
  main = false,
}: {
  following: React.ReactNode;
  followers: React.ReactNode;
  followingCount: number;
  followersCount: number;
  initial?: "following" | "followers";
  /** the tabs in the feed's own People sheet: "Follow someone" turns them to Following */
  main?: boolean;
}) {
  const [tab, setTab] = useState(initial);
  useEffect(() => {
    if (!main) return;
    const toFollowing = () => flushSync(() => setTab("following"));
    window.addEventListener(OPEN_PEOPLE, toFollowing);
    return () => window.removeEventListener(OPEN_PEOPLE, toFollowing);
  }, [main]);
  const tabs = [
    { id: "following" as const, label: "Following", n: followingCount },
    { id: "followers" as const, label: "Followers", n: followersCount },
  ];
  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="People" className="flex gap-1 rounded-xl bg-muted/70 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13.5px] font-medium transition-colors ${
              tab === t.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
            <span className="tabular-nums">{t.n}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel">{tab === "following" ? following : followers}</div>
    </div>
  );
}
