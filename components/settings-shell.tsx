import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { FilterTabs } from "@/components/filter-tabs";
import { PageHead, frame, measure } from "@/components/page-frame";
import { unreadActivityCounts } from "@/lib/activity";
import { hostedBy } from "@/lib/email/config";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { supportOffered } from "@/lib/support/config";

const PAGES = [
  { key: "profile", href: "/settings", label: "Profile" },
  { key: "podcast", href: "/settings/podcast", label: "Podcast" },
  { key: "email", href: "/settings/email", label: "Email" },
  { key: "support", href: "/settings/support", label: "Support" },
  { key: "community", href: "/settings/community", label: "Community" },
  { key: "account", href: "/settings/account", label: "Account" },
] as const;

/** The frame every Settings page shares: header, title, and the pages as tabs. */
export function SettingsShell({ current, children }: { current: (typeof PAGES)[number]["key"]; children: ReactNode }) {
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "Settings" }} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Settings" />
        <div className={measure}>
          <FilterTabs label="Settings pages" items={PAGES.filter((p) => (p.key !== "support" || supportOffered()) && (p.key !== "community" || hostedBy())).map((p) => ({ href: p.href, label: p.label, active: p.key === current }))} />
          <div className="flex flex-col gap-6 pt-7">{children}</div>
        </div>
      </div>
    </main>
  );
}
