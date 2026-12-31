import { AppHeader } from "@/components/app-header";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

/** The header every starter pack page shares. */
export function PacksHeader({ authed, back, detail }: { authed: boolean; back: string; detail?: string }) {
  const folio = { section: "Starter packs", detail };
  return authed ? (
    <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back={back} folio={folio} />
  ) : (
    <AppHeader handle={config.displayHandle} me={getProfile()} back={back} folio={folio} />
  );
}
