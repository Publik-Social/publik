import { AppHeader } from "@/components/app-header";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

/** The header every starter pack page shares. */
export function PacksHeader({ authed, back }: { authed: boolean; back: string }) {
  return authed ? (
    <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back={back} />
  ) : (
    <AppHeader handle={config.displayHandle} me={getProfile()} back={back} />
  );
}
