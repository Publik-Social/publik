/**
 * The two plans on a copy that publik.social hosts (PUBLIK_HOSTED_BY is set).
 * Personal is everything you post with and one group. Creator adds support
 * from readers and more room (lib/plan.ts). Everyone who runs Publik
 * themselves has it all. "Community" in the code is Creator: it began as an
 * add-on with that name. The owner changes plan at the host, and this copy
 * asks once an hour, and whenever the owner opens Settings > Features.
 *
 * The same answer says whether the plan has ended and the copy is paused
 * (lib/paused.ts). Then it asks every minute, to be back soon after paying.
 *
 * After going back to Personal nothing new can start; what's already running goes on.
 */
import { saveFriends } from "@/lib/arrivals";
import { hostedBy } from "@/lib/email/config";
import { isPaused, setPaused } from "@/lib/paused";
import { planLimits, savePlanLimits } from "@/lib/plan";
import { getSetting, setSetting } from "@/lib/settings";
import { hostSteps } from "@/lib/host-steps";

/** /settings/community leads here too */
export const COMMUNITY_PAGE = "/settings/features#creator";
/** the owner's private account page at the host: "Download everything" leaves it out */
export const COMMUNITY_URL = "community_url";

const HOUR = 60 * 60_000;
const state = ((globalThis as { __publikCommunity?: { next: number; steps?: string } }).__publikCommunity ??= { next: 0 });

/** Whether they're on Creator. The last answer from the host counts until there's a new one. */
export const hasCommunity = (): boolean => !hostedBy() || getSetting("community") === "1";

/** How many groups they can have. Existing ones stay, also when there are more. */
export const groupLimit = (): number => (hostedBy() ? (planLimits()?.groups ?? (hasCommunity() ? 1 : 0)) : Infinity);

/** How many members each group has room for. */
export const memberLimit = (): number => planLimits()?.members ?? Infinity;

/** Where to change plan, and what Creator costs a month in euros if the host says. Null until the host has answered. */
export function communityOffer(): { price: string | null; url: string } | null {
  const url = getSetting(COMMUNITY_URL);
  return url ? { price: getSetting("creator_price") || null, url } : null;
}

/** Ask the host. False when it didn't answer, and then nothing changes. */
export async function checkCommunity(): Promise<boolean> {
  const host = hostedBy();
  const key = process.env.PLAN_KEY;
  if (!host || !key) return false;
  try {
    const res = await fetch(process.env.PLAN_API ?? `https://${host}/api/plan`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: hostSteps(),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    const plan = (await res.json()) as { community?: unknown; paused?: unknown; limits?: unknown; creatorPrice?: unknown; url?: unknown; friends?: unknown };
    if (typeof plan.community !== "boolean" || typeof plan.url !== "string" || !/^https?:\/\//.test(plan.url)) {
      throw new Error("unexpected answer");
    }
    setSetting("community", plan.community ? "1" : "0");
    setSetting("creator_price", typeof plan.creatorPrice === "string" ? plan.creatorPrice : "");
    savePlanLimits(plan.limits);
    setSetting(COMMUNITY_URL, plan.url);
    // a host that doesn't pause leaves it out
    setPaused(plan.paused === true);
    // looks each one up at their own Publik: nobody waits for that
    void saveFriends(plan.friends).catch((error) => console.error("[arrivals]", error));
    return true;
  } catch (error) {
    console.error("[community] couldn't check the plan:", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Once an hour, every minute while paused, and once more right after setup or the first post, from lib/clock.ts. */
export async function checkCommunityHourly(at = Date.now()): Promise<void> {
  if (!hostedBy()) return;
  const steps = hostSteps();
  if (at < state.next && !isPaused() && steps === state.steps) return;
  state.next = at + HOUR;
  state.steps = steps;
  await checkCommunity();
}
