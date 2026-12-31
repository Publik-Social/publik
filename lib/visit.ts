/**
 * "Since your last visit", stable for the whole visit.
 *
 * The old marker was overwritten on every render, so a refresh (or any
 * server action re-rendering the page) erased "new" before it was read.
 * Now a visit is a run of renders with gaps under VISIT_GAP; the marker
 * only moves when a new visit starts, and then to where the previous
 * visit ended.
 */
import { getSetting, setSetting } from "@/lib/settings";

export const VISIT_GAP_MS = 30 * 60 * 1000;

/** Pure step function — the settings I/O lives in feedVisit(). */
export function nextVisit(
  state: { lastActive: string | null; since: string | null },
  nowIso: string,
): { lastActive: string; since: string | null } {
  const last = state.lastActive ? Date.parse(state.lastActive) : NaN;
  const newVisit = !Number.isFinite(last) || Date.parse(nowIso) - last > VISIT_GAP_MS;
  return {
    lastActive: nowIso,
    // first ever visit: nothing is "since" anything
    since: newVisit ? (state.lastActive ?? null) : state.since,
  };
}

/** Call once per feed render; returns the ISO time "new" is measured from (null on the first visit). */
export function feedVisit(now = new Date()): string | null {
  const next = nextVisit(
    {
      // first run after the change: continue from the old per-render marker
      lastActive: getSetting("feed_last_active") ?? getSetting("home_last_seen") ?? null,
      since: getSetting("feed_since") ?? null,
    },
    now.toISOString(),
  );
  setSetting("feed_last_active", next.lastActive);
  if (next.since) setSetting("feed_since", next.since);
  return next.since;
}
