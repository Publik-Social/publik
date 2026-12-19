import Link from "next/link";
import { Bell, ChevronRight } from "lucide-react";
import type { ActivityCounts } from "@/lib/activity";

/**
 * Top of the Feed pane: "did anyone react to me?" — only when the answer
 * is yes (no "nothing new" filler). Counts by reason, links to Activity.
 */
export function ActivityStrip({ counts }: { counts: ActivityCounts }) {
  if (counts.total === 0) return null;
  const parts = (
    [
      [counts.requests, "follow request", "follow requests"],
      [counts.reply, "reply", "replies"],
      [counts.mention, "mention", "mentions"],
      [counts.boost, "boost", "boosts"],
      [counts.like, "like", "likes"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);

  return (
    <Link
      href="/activity"
      className="surface flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
      aria-label={`Activity: ${parts.join(", ")}`}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary dark:bg-primary/20 dark:text-accent-foreground">
        <Bell className="size-[18px]" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">
          {counts.requests > 0 && counts.requests === counts.total ? "People want to follow you" : "New activity on your posts"}
        </span>
        <span className="block truncate text-[13px] text-muted-foreground">{parts.join(" · ")}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
