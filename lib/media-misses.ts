/**
 * Someone asking for one missing upload after another is trying addresses.
 * After 100 misses in ten minutes their network waits. Only for the short
 * addresses of older uploads; the long ones can't be found by trying.
 */
import { networkOf } from "@/lib/login-limit";

const MAX = 100;
const WINDOW_MS = 10 * 60_000;
/** misses per network since `since`; everyone starts over every ten minutes */
let misses = new Map<string, number>();
let since = 0;

function fresh(at: number): Map<string, number> {
  if (at - since >= WINDOW_MS) {
    misses = new Map();
    since = at;
  }
  return misses;
}

export function tooManyMisses(ip: string, at = Date.now()): boolean {
  return (fresh(at).get(networkOf(ip)) ?? 0) >= MAX;
}

export function recordMiss(ip: string, at = Date.now()): void {
  const seen = fresh(at);
  const key = networkOf(ip);
  seen.set(key, (seen.get(key) ?? 0) + 1);
}
