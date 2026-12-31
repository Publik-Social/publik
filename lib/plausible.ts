/**
 * Visitor numbers through her own Plausible account (Settings > Features),
 * off until she connects one.
 *
 * Plausible's script is not on her pages. A page tells her own Publik it was
 * opened (components/visit-counter, /api/visit), and Publik passes it on
 * through Plausible's events API. So nothing from another company loads in a
 * reader's browser, nothing is stored there, and it's decided here what
 * leaves: the page's address, where they came from, and the browser name and
 * IP address, which Plausible needs to tell visitors apart and doesn't keep
 * (https://plausible.io/data-policy). She herself is never counted, nor is
 * anyone whose browser asks not to be tracked.
 */
import { isIP } from "node:net";
import { config } from "@/lib/config";
import { countedPath } from "@/lib/counted-path";
import { clientIp } from "@/lib/login-limit";
import { mayFetch } from "@/lib/remote-follow";
import { getSetting, setSetting } from "@/lib/settings";

export const PLAUSIBLE = "https://plausible.io";

const SITE = "plausible_site";
const SERVER = "plausible_server";
const ON = "plausible_on";

export type PlausibleAccount = {
  /** the site's name in Plausible, "example.com" */
  site: string;
  /** where Plausible runs: plausible.io, or a server of her own */
  server: string;
};

export function plausibleAccount(): PlausibleAccount | null {
  const site = getSetting(SITE);
  return site ? { site, server: getSetting(SERVER) || PLAUSIBLE } : null;
}

export const plausibleOn = (): boolean => plausibleAccount() != null && getSetting(ON) === "1";
export const setPlausibleOn = (on: boolean): void => setSetting(ON, on ? "1" : "0");

export function savePlausible({ site, server }: PlausibleAccount): void {
  setSetting(SITE, site);
  setSetting(SERVER, server);
}

export function forgetPlausible(): void {
  for (const key of [SITE, SERVER, ON]) setSetting(key, "");
}

export const dashboardUrl = ({ site, server }: PlausibleAccount) => `${server}/${encodeURIComponent(site)}`;

/** "https://www.Example.com/" → "www.example.com"; null when it can't be a site's name. */
export function cleanSite(raw: string): string | null {
  const site = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return site.length <= 253 && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[a-z0-9._~/-]+)?$/.test(site) ? site : null;
}

/** The address of her own Plausible, as an origin. Empty means plausible.io. */
export function cleanServer(raw: string): string | null {
  const typed = raw.trim();
  if (!typed) return PLAUSIBLE;
  try {
    const url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** Global Privacy Control, or the older Do Not Track. */
const asksNotTo = (headers: Headers) => headers.get("sec-gpc") === "1" || headers.get("dnt") === "1";

/** Kept from the address, because links in newsletters and posts use them to say where a visit came from. */
const SOURCES = new Set(["ref", "source", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]);

type View = { url: string; referrer?: string };

/** What Plausible is told about an opened page, or null when it isn't one to count. */
export function viewOf(page: unknown, referrer: unknown): View | null {
  if (typeof page !== "string" || page.length > 2000 || !/^\/(?!\/)/.test(page)) return null;
  const url = new URL(page, config.origin);
  if (!countedPath(url.pathname)) return null;
  for (const name of [...url.searchParams.keys()]) if (!SOURCES.has(name)) url.searchParams.delete(name);
  url.hash = "";
  return { url: url.toString(), referrer: cameFrom(referrer, url.host) };
}

/** The page they came from, without its parameters. Nothing when that was here. */
function cameFrom(raw: unknown, here: string): string | undefined {
  if (typeof raw !== "string" || !raw || raw.length > 2000) return undefined;
  try {
    const url = new URL(raw);
    return /^https?:$/.test(url.protocol) && url.host !== here ? url.origin + url.pathname : undefined;
  } catch {
    return undefined;
  }
}

/** `dropped`: Plausible answered but didn't count it. It doesn't say why. */
export type Told = "counted" | "dropped" | "unreachable";

async function tell({ site, server }: PlausibleAccount, view: View, visitor: Headers): Promise<Told> {
  // an address she typed: never one inside the server's own network
  if (server !== PLAUSIBLE && !(await mayFetch(server))) return "unreachable";
  const ip = clientIp(visitor);
  try {
    const res = await fetch(`${server}/api/event`, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: {
        "content-type": "application/json",
        "user-agent": visitor.get("user-agent") ?? "",
        ...(isIP(ip) ? { "x-forwarded-for": ip } : {}),
      },
      body: JSON.stringify({ name: "pageview", domain: site, ...view }),
    });
    await res.body?.cancel();
    if (res.status !== 202) return "unreachable";
    return res.headers.has("x-plausible-dropped") ? "dropped" : "counted";
  } catch {
    return "unreachable";
  }
}

/** One visit, hers, when she connects: Plausible waits for the first one, and this shows whether it arrives. */
export const tryPlausible = (account: PlausibleAccount, visitor: Headers): Promise<Told> => tell(account, { url: `${config.origin.replace(/\/$/, "")}/` }, visitor);

/** Many at once means Plausible is slow, or someone is flooding the page: let the rest go uncounted. */
const MAX_WAITING = 50;
let waiting = 0;

/**
 * A visitor opened a page. Returns what is left to do once they have their
 * answer, or null when this visit isn't counted. The caller has checked that
 * it isn't her.
 */
export function countVisit(page: unknown, referrer: unknown, visitor: Headers): (() => Promise<void>) | null {
  const account = plausibleOn() ? plausibleAccount() : null;
  if (!account || asksNotTo(visitor) || waiting >= MAX_WAITING) return null;
  const view = viewOf(page, referrer);
  if (!view) return null;
  waiting++;
  return async () => {
    try {
      const told = await tell(account, view, visitor);
      if (told === "unreachable") console.error("[plausible] a visit wasn't counted: no answer from", account.server);
    } finally {
      waiting--;
    }
  };
}
