/**
 * What the owner's plan has room for, on a copy that someone else hosts
 * (PUBLIK_HOSTED_BY is set). The host says so when lib/community.ts asks;
 * the last answer counts until there's a new one. People who run Publik
 * themselves have no plan, and no limits but the ones they set.
 *
 * Going over never deletes anything: no new groups, members, emails or
 * uploads until there's room again.
 */
import { getSetting, setSetting } from "@/lib/settings";

const KEY = "plan_limits";
const NAMES = ["groups", "members", "emails", "storageGb"] as const;

/** `members`: in each group. `emails`: a month. */
export type PlanLimits = Record<(typeof NAMES)[number], number>;

const read = (raw: unknown): PlanLimits | null => {
  if (!raw || typeof raw !== "object") return null;
  const given = raw as Record<string, unknown>;
  const fine = NAMES.every((n) => Number.isFinite(given[n]) && Number(given[n]) >= 0);
  return fine ? (Object.fromEntries(NAMES.map((n) => [n, Number(given[n])])) as PlanLimits) : null;
};

/** Null when nobody hosts this Publik, or the host doesn't say. */
export function planLimits(): PlanLimits | null {
  if (!process.env.PUBLIK_HOSTED_BY?.trim()) return null;
  try {
    return read(JSON.parse(getSetting(KEY) || "null"));
  } catch {
    return null;
  }
}

/** Keep the host's answer. Hosts from before there were limits leave them out. */
export function savePlanLimits(raw: unknown): void {
  const limits = read(raw);
  setSetting(KEY, limits ? JSON.stringify(limits) : "");
}
