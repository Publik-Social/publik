/**
 * How often visitors may use a form that sends an email or asks another
 * server something: per visitor in an hour, and for everyone together in an
 * hour and in a day, so many computers at once don't get further than one.
 * In memory, like lib/login-limit: a restart forgetting the counts is fine.
 */
import { networkOf } from "@/lib/login-limit";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

type Hit = { from: string; at: number };
export type Limits = { visitor: number; hour: number; day: number };

const store = ((globalThis as { __publikVisits?: Map<string, Hit[]> }).__publikVisits ??= new Map());

/** Counts this use of `form`. False when it is one too many; those aren't counted. */
export function mayVisit(form: string, ip: string, limits: Limits, at = Date.now()): boolean {
  const hits = (store.get(form) ?? []).filter((h: Hit) => at - h.at < DAY);
  store.set(form, hits);
  const recent = hits.filter((h: Hit) => at - h.at < HOUR);
  const from = networkOf(ip);
  if (hits.length >= limits.day || recent.length >= limits.hour || recent.filter((h: Hit) => h.from === from).length >= limits.visitor) return false;
  hits.push({ from, at });
  return true;
}

/** Looking up a visitor's own server, to follow or join from there. */
export const mayLookUp = (ip: string): boolean => mayVisit("lookup", ip, { visitor: 40, hour: 600, day: 5000 });

/** Searching her public posts: each one reads through all of them. */
export const maySearch = (ip: string): boolean => mayVisit("search", ip, { visitor: 120, hour: 1200, day: 8000 });
