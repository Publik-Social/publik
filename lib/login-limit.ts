/**
 * Rate limit for failed sign-ins (2026-12-20). There is one password and
 * no username, so guessing is the whole attack: after 5 failures from one
 * address in 15 minutes that address waits out the rest of the window, and
 * after 50 failures from anywhere in an hour every sign-in waits, which
 * caps guessing spread over many addresses. In memory: the app runs as one
 * process (Render Starter), and a restart forgetting the counts is fine.
 */
const PER_IP = { max: 5, windowMs: 15 * 60_000 };
const GLOBAL = { max: 50, windowMs: 60 * 60_000 };

type Hits = number[];
const store: { ip: Map<string, Hits>; all: Hits } = ((globalThis as { __publikLoginLimit?: { ip: Map<string, Hits>; all: Hits } })
  .__publikLoginLimit ??= { ip: new Map(), all: [] });

function recent(hits: Hits, windowMs: number, at: number): Hits {
  return hits.filter((t) => at - t < windowMs);
}

/** True when this address (or everyone) has used up its failed attempts. */
export function loginBlocked(ip: string, at = Date.now()): boolean {
  store.all = recent(store.all, GLOBAL.windowMs, at);
  const mine = recent(store.ip.get(ip) ?? [], PER_IP.windowMs, at);
  if (mine.length) store.ip.set(ip, mine);
  else store.ip.delete(ip);
  return mine.length >= PER_IP.max || store.all.length >= GLOBAL.max;
}

export function recordFailedLogin(ip: string, at = Date.now()): void {
  store.ip.set(ip, [...recent(store.ip.get(ip) ?? [], PER_IP.windowMs, at), at]);
  store.all.push(at);
}

/** A right password clears that address's failures. */
export function clearFailedLogins(ip: string): void {
  store.ip.delete(ip);
}

/** The client's address behind Render's proxy: the first X-Forwarded-For entry. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "local";
}
