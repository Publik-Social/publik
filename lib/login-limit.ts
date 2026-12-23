/**
 * Rate limit for failed sign-ins (2026-12-20). There is one password and no
 * username, so guessing is the whole attack.
 *
 * - One address: 5 failures in 15 minutes, then it waits.
 * - Many addresses at once: after 50 failures from anywhere in an hour, each
 *   address gets 3 in an hour. It is never zero: a limit that stops
 *   everyone would let a stranger keep her out of her own Publik.
 * - A browser she has signed in with before (lib/auth.ts knownDevice) is
 *   counted by itself, whatever others do.
 *
 * In memory: the app runs as one process (Render Starter), and a restart
 * forgetting the counts is fine.
 */
const HOUR = 60 * 60_000;
const CALM = { max: 5, windowMs: 15 * 60_000 };
const BUSY = { max: 3, windowMs: HOUR };
const BUSY_AFTER = 50;

type Hit = { key: string; at: number };
const store: { hits: Hit[] } = ((globalThis as { __publikLoginHits?: { hits: Hit[] } }).__publikLoginHits ??= { hits: [] });

/**
 * What counts as one address. An IPv6 connection comes with a whole network
 * of addresses, so those count together (the first 56 bits).
 */
export function networkOf(ip: string): string {
  if (!ip.includes(":")) return ip;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  const [head, tail] = ip.toLowerCase().split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill("0"), ...right].map((g) => parseInt(g, 16) || 0);
  return [groups[0] ?? 0, groups[1] ?? 0, groups[2] ?? 0, (groups[3] ?? 0) & 0xff00].map((g) => g.toString(16)).join(":") + "::/56";
}

const keyOf = (ip: string, device?: string | null) => (device ? `device:${device}` : networkOf(ip));

/** True when this address (or this known browser) has used up its failed attempts. */
export function loginBlocked(ip: string, device?: string | null, at = Date.now()): boolean {
  store.hits = store.hits.filter((h) => at - h.at < HOUR);
  const key = keyOf(ip, device);
  const { max, windowMs } = !device && store.hits.length >= BUSY_AFTER ? BUSY : CALM;
  return store.hits.filter((h) => h.key === key && at - h.at < windowMs).length >= max;
}

export function recordFailedLogin(ip: string, device?: string | null, at = Date.now()): void {
  store.hits.push({ key: keyOf(ip, device), at });
}

/** A right password clears that address's failures. */
export function clearFailedLogins(ip: string, device?: string | null): void {
  const key = keyOf(ip, device);
  store.hits = store.hits.filter((h) => h.key !== key);
}

/**
 * The client's address. Caddy (hosted copies) puts it first in X-Forwarded-For
 * and drops what the visitor sent there. Render only adds to the header, so
 * there the address its own front door saw comes first.
 */
export function clientIp(headers: Headers): string {
  const seen = process.env.RENDER ? headers.get("cf-connecting-ip")?.trim() : null;
  return seen || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "local";
}
