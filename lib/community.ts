/**
 * Community, the add-on for groups and support from readers. Free for
 * everyone who runs Publik themselves. On a copy that publik.social hosts
 * (PUBLIK_HOSTED_BY is set) the owner adds it to their plan there, and this
 * copy asks once an hour, and whenever the owner opens Settings > Features.
 *
 * The same answer says whether the plan has ended and the copy is paused
 * (lib/paused.ts). Then it asks every minute, to be back soon after paying.
 *
 * Without it nothing new can start; what's already running goes on.
 */
import { hostedBy } from "@/lib/email/config";
import { isPaused, setPaused } from "@/lib/paused";
import { getSetting, setSetting } from "@/lib/settings";

/** /settings/community leads here too: publik.social sends people there after they add it */
export const COMMUNITY_PAGE = "/settings/features#community";
/** the owner's private account page at the host: "Download everything" leaves it out */
export const COMMUNITY_URL = "community_url";

const HOUR = 60 * 60_000;
const state = ((globalThis as { __publikCommunity?: { next: number } }).__publikCommunity ??= { next: 0 });

/** The last answer from the host counts until there's a new one. */
export const hasCommunity = (): boolean => !hostedBy() || getSetting("community") === "1";

/** What a month costs, in euros, and where to add or remove it. Null until the host has answered. */
export function communityOffer(): { price: string; url: string } | null {
  const price = getSetting("community_price");
  const url = getSetting(COMMUNITY_URL);
  return price && url ? { price, url } : null;
}

/** Ask the host. False when it didn't answer, and then nothing changes. */
export async function checkCommunity(): Promise<boolean> {
  const host = hostedBy();
  const key = process.env.PLAN_KEY;
  if (!host || !key) return false;
  try {
    const res = await fetch(process.env.PLAN_API ?? `https://${host}/api/plan`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    const plan = (await res.json()) as { community?: unknown; paused?: unknown; price?: unknown; url?: unknown };
    if (typeof plan.community !== "boolean" || typeof plan.price !== "string" || typeof plan.url !== "string" || !/^https?:\/\//.test(plan.url)) {
      throw new Error("unexpected answer");
    }
    setSetting("community", plan.community ? "1" : "0");
    setSetting("community_price", plan.price);
    setSetting(COMMUNITY_URL, plan.url);
    // a host that doesn't pause leaves it out
    setPaused(plan.paused === true);
    return true;
  } catch (error) {
    console.error("[community] couldn't check the plan:", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Once an hour, and every minute while paused, from lib/clock.ts. */
export async function checkCommunityHourly(at = Date.now()): Promise<void> {
  if (!hostedBy() || (at < state.next && !isPaused())) return;
  state.next = at + HOUR;
  await checkCommunity();
}
