/**
 * "Follow from your own app" for visitors (design round 3, the article's
 * follow box). The reader types their address (you@mastodon.social); we
 * ask their server, over WebFinger, for its "subscribe" link template and
 * send them there with her address filled in. Their own app then shows
 * its Follow button: nobody types a password here.
 *
 * This fetches a server the visitor names, so it is fenced in: https only,
 * a plain hostname (no IP literals, no ports), every resolved address
 * public, a short timeout, a small body, and redirects followed by hand
 * with the same checks at each hop.
 */
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

const SUBSCRIBE_REL = "http://ostatus.org/schema/1.0/subscribe";
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const USER = /^[a-z0-9_.-]{1,64}$/i;
const MAX_BYTES = 64 * 1024;
const MAX_HOPS = 2;

export type RemoteFollowDeps = {
  fetch: typeof fetch;
  lookup: (host: string) => Promise<{ address: string }[]>;
};

const defaultDeps: RemoteFollowDeps = {
  fetch: (...a) => fetch(...a),
  lookup: (host) => dnsLookup(host, { all: true, verbatim: true }),
};

/** "@you@mastodon.social" or "you@mastodon.social" → parts; anything else → null. */
export function parseAddress(raw: string): { user: string; host: string } | null {
  const m = /^@?([^@\s]+)@([^@\s/]+)$/.exec(raw.trim());
  if (!m) return null;
  const [, user, host] = m;
  if (!USER.test(user) || !HOST.test(host) || isIP(host)) return null;
  return { user, host: host.toLowerCase() };
}

/** Loopback, private, link-local, CGNAT, multicast and other non-public ranges. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (mapped) return isPrivateAddress(mapped[1]);
    return (
      s === "::" || s === "::1" ||
      /^f[cd]/.test(s) || // unique local fc00::/7
      /^fe[89ab]/.test(s) || // link-local fe80::/10
      /^ff/.test(s) || // multicast
      s.startsWith("64:ff9b:") || s.startsWith("100::") || s.startsWith("2001:db8")
    );
  }
  return true;
}

/** `raw` as a URL when it is https on a public hostname (every address it resolves to public), else null. */
export async function publicHttpsUrl(raw: string, deps: RemoteFollowDeps = defaultDeps): Promise<URL | null> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (!HOST.test(url.hostname) || isIP(url.hostname)) return null;
  try {
    const addrs = await deps.lookup(url.hostname);
    if (addrs.length === 0 || addrs.some((a) => isPrivateAddress(a.address))) return null;
  } catch {
    return null;
  }
  return url;
}

/**
 * Whether her server may fetch an address that came from someone else.
 * PUBLIK_ALLOW_PRIVATE_ADDRESS=1 lifts it, for testing two copies on one computer.
 */
export async function mayFetch(raw: string): Promise<boolean> {
  return process.env.PUBLIK_ALLOW_PRIVATE_ADDRESS === "1" || (await publicHttpsUrl(raw)) != null;
}

export async function readSmallJson(res: Response): Promise<unknown> {
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) return null;
  const text = await res.text();
  if (text.length > MAX_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Where to send a visitor so their own app can follow `target`
 * ("anna@loverus.se"), or null when their server can't be asked or has no
 * subscribe link. Never throws.
 */
export async function subscribeUrl(address: string, target: string, deps: RemoteFollowDeps = defaultDeps): Promise<string | null> {
  const who = parseAddress(address);
  if (!who) return null;
  let next = `https://${who.host}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${who.user}@${who.host}`)}`;
  try {
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const url = await publicHttpsUrl(next, deps);
      if (!url) return null;
      const res = await deps.fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
        headers: { accept: "application/jrd+json, application/json" },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return null;
        next = new URL(loc, url).toString();
        continue;
      }
      if (!res.ok) return null;
      const jrd = (await readSmallJson(res)) as { links?: { rel?: unknown; template?: unknown }[] } | null;
      const template = jrd?.links?.find((l) => l?.rel === SUBSCRIBE_REL && typeof l.template === "string")?.template as
        | string
        | undefined;
      if (!template || !template.includes("{uri}")) return null;
      const out = new URL(template.replace("{uri}", encodeURIComponent(target)));
      return out.protocol === "https:" ? out.toString() : null;
    }
  } catch {
    return null;
  }
  return null;
}
