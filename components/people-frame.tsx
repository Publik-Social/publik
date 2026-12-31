import Link from "next/link";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { InviteButton } from "@/components/invite-friend";
import { PageHead, frame, measure } from "@/components/page-frame";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { listFollowers } from "@/lib/followers";
import { getProfile } from "@/lib/profile";
import { listFollowing, unreadCount } from "@/lib/social";

export type PeopleTab = "following" | "followers" | "packs";

/**
 * People: who she follows, who follows her, and starter packs, on one page
 * with three tabs (it was a sheet over the feed, and
 * starter packs a page of its own). The tabs are links, so each has an
 * address; starter packs keep theirs, /packs, which visitors have too.
 */
export function PeopleFrame({ tab, children }: { tab: PeopleTab; children: ReactNode }) {
  const tabs: { id: PeopleTab; href: string; label: string; n?: number }[] = [
    { id: "following", href: "/people", label: "Following", n: listFollowing().filter((p) => p.state === "accepted").length },
    { id: "followers", href: "/people?tab=followers", label: "Followers", n: listFollowers().length },
    { id: "packs", href: "/packs", label: "Starter packs" },
  ];
  return (
    <main className="min-h-screen pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={getProfile()}
        unread={unreadCount()}
        activity={unreadActivityCounts().total}
        authed
        back="/"
        folio={{ section: "People" }}
      />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="People" aside={<InviteButton />} />
        <div className={`${measure} flex flex-col gap-6 pt-6`}>
          <nav aria-label="People" className="flex gap-1 rounded-xl bg-muted/70 p-1">
            {tabs.map((t) => (
              <Link
                key={t.id}
                href={t.href}
                aria-current={tab === t.id ? "page" : undefined}
                className={`flex h-9 flex-auto items-center justify-center gap-1.5 rounded-lg px-1 text-[13.5px] font-medium whitespace-nowrap transition-colors ${
                  tab === t.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
                {t.n != null && <span className="tabular-nums">{t.n}</span>}
              </Link>
            ))}
          </nav>
          {children}
        </div>
      </div>
    </main>
  );
}
