/**
 * "Follow from your own app" for visitors. The reader types their address (you@mastodon.social); we
 * ask their server, over WebFinger, for its "subscribe" link template and
 * send them there with her address filled in. Their own app then shows
 * its Follow button: nobody types a password here.
 *
 * This fetches a server the visitor names, so it is fenced in: https only,
 * a plain hostname (no IP literals, no ports), every resolved address
 * public, a short timeout, a small body, and redirects followed by hand
 * with the same checks at each hop.
 */
import { lookup as dnsLookup, resolveMx } from "node:dns/promises";
import { isIP } from "node:net";

const SUBSCRIBE_REL = "http://ostatus.org/schema/1.0/subscribe";
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const USER = /^[a-z0-9_.-]{1,64}$/i;
const MAX_BYTES = 64 * 1024;
const MAX_HOPS = 2;

export type RemoteFollowDeps = {
  fetch: typeof fetch;
  lookup: (host: string) => Promise<{ address: string }[]>;
  /** whether the domain receives email */
  mail: (host: string) => Promise<boolean>;
};

const defaultDeps: RemoteFollowDeps = {
  fetch: (...a) => fetch(...a),
  lookup: (host) => dnsLookup(host, { all: true, verbatim: true }),
  mail: (host) => resolveMx(host).then((mx) => mx.some((m) => m.exchange !== ""), () => false),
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
    const [a, b, c] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      // only these two: the rest of 192.0 is public, and WordPress.com's blogs live there
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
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

/** A small answer from a server a visitor named: redirects by hand, the same checks at each hop. "silent" = it never answered. */
async function ask(first: string, accept: string, deps: RemoteFollowDeps): Promise<Response | "silent" | null> {
  let next = first;
  try {
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const url = await publicHttpsUrl(next, deps);
      if (!url) return null;
      const res = await deps.fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5000), headers: { accept } });
      if (res.status < 300 || res.status >= 400) return res.ok ? res : null;
      const loc = res.headers.get("location");
      if (!loc) return null;
      next = new URL(loc, url).toString();
    }
  } catch {
    return "silent";
  }
  return null;
}

async function askJson(url: string, accept: string, deps: RemoteFollowDeps): Promise<unknown> {
  const res = await ask(url, accept, deps);
  if (res === "silent" || res === null) return null;
  return readSmallJson(res).catch(() => null);
}

/**
 * Where to send a visitor so their own app can follow `target`
 * ("lea@example.com"), or null when their server can't be asked or has no
 * subscribe link. Never throws.
 */
export async function subscribeUrl(address: string, target: string, deps: RemoteFollowDeps = defaultDeps): Promise<string | null> {
  const who = parseAddress(address);
  if (!who) return null;
  const jrd = (await askJson(
    `https://${who.host}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${who.user}@${who.host}`)}`,
    "application/jrd+json, application/json",
    deps,
  )) as { links?: { rel?: unknown; template?: unknown }[] } | null;
  const links = Array.isArray(jrd?.links) ? jrd.links : [];
  const template = links.find((l) => l?.rel === SUBSCRIBE_REL && typeof l.template === "string")?.template as string | undefined;
  if (!template || !template.includes("{uri}")) return null;
  try {
    const out = new URL(template.replace("{uri}", encodeURIComponent(target)));
    return out.protocol === "https:" ? out.toString() : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ *
 * The follow box has one field for an email address or a social one, and
 * they look the same. So the domain is asked (never with the name before
 * the @) whether a social server lives there, and whether it gets email.
 * ------------------------------------------------------------------ */

/** Email services: no need to ask them anything. */
const MAIL_ONLY = new RegExp(
  `^(?:${[
    "gmail\\.com|googlemail\\.com|(?:icloud|me|mac)\\.com",
    "(?:outlook|hotmail|live|msn|yahoo|ymail)\\.(?:com|co\\.[a-z]{2}|[a-z]{2})",
    "proton\\.me|protonmail\\.com|pm\\.me|tutanota\\.com|tuta\\.(?:com|io)|fastmail\\.com|hey\\.com|aol\\.com|zoho\\.com",
    "gmx\\.(?:com|net|de|at|ch)|web\\.de|posteo\\.(?:de|net)|mailbox\\.org|telia\\.com|bredband2\\.com|comhem\\.se|spray\\.se",
  ].join("|")})$`,
);

/** a server this small is somebody's own: its domain may well be their email too */
const OWN_SERVER = 10;

export type Lives = { social: boolean; publik: boolean; mail: boolean };

/** What lives at a domain. A server that doesn't answer counts as social and mail alike when it gets email, so the visitor is asked. */
export async function whatLivesAt(host: string, deps: RemoteFollowDeps = defaultDeps): Promise<Lives> {
  if (MAIL_ONLY.test(host)) return { social: false, publik: false, mail: true };
  const [res, mail] = await Promise.all([ask(`https://${host}/.well-known/nodeinfo`, "application/json", deps), deps.mail(host)]);
  if (res === "silent") return { social: true, publik: false, mail };
  const index = res && ((await readSmallJson(res).catch(() => null)) as { links?: { rel?: unknown; href?: unknown }[] } | null);
  const links = Array.isArray(index?.links) ? index.links : [];
  const href = links.findLast((l) => String(l?.rel).includes("nodeinfo") && typeof l.href === "string")?.href as string | undefined;
  if (!href) {
    // servers whose addresses use another domain than their own often send on only this one and WebFinger
    const meta = await ask(`https://${host}/.well-known/host-meta`, "application/xrd+xml, application/xml", deps);
    const social = meta !== null && meta !== "silent" && /webfinger/i.test((await meta.text().catch(() => "")).slice(0, MAX_BYTES));
    return { social, publik: false, mail };
  }
  const info = (await askJson(href, "application/json", deps)) as {
    software?: { name?: unknown };
    usage?: { users?: { total?: unknown } };
  } | null;
  const total = info?.usage?.users?.total;
  const big = typeof total === "number" && total > OWN_SERVER;
  return { social: true, publik: info?.software?.name === "publik", mail: mail && !big };
}

export type Reading =
  /** `address` is null for a bare domain: only a Publik, home to one person, can be followed from by that alone */
  | { kind: "social"; host: string; address: string | null; publik: boolean }
  | { kind: "email"; host: string }
  | { kind: "either"; host: string; publik: boolean }
  /** "mastodon.social": a server, but not who they are there */
  | { kind: "name"; host: string }
  | { kind: "bad" };

/** What a visitor typed in the follow box: "@you@host" is always social, "you@host" depends on the host, "host" may be a Publik. */
export async function readVisitor(raw: string, deps: RemoteFollowDeps = defaultDeps): Promise<Reading> {
  const typed = raw.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (HOST.test(typed) && !isIP(typed)) {
    const host = typed.toLowerCase();
    const at = await whatLivesAt(host, deps);
    return at.publik ? { kind: "social", host, address: null, publik: true } : at.social ? { kind: "name", host } : { kind: "bad" };
  }
  const who = parseAddress(typed);
  if (!who) {
    // email allows more before the @ than social addresses do ("sam+news@…")
    const host = /^[^@\s]+@([^@\s/]+)$/.exec(typed)?.[1]?.toLowerCase();
    return host && HOST.test(host) && !isIP(host) ? { kind: "email", host } : { kind: "bad" };
  }
  const { host } = who;
  const address = `${who.user}@${host}`;
  const at = await whatLivesAt(host, deps);
  if (typed.startsWith("@")) return { kind: "social", host, address, publik: at.publik };
  if (at.social) return at.mail ? { kind: "either", host, publik: at.publik } : { kind: "social", host, address, publik: at.publik };
  return { kind: "email", host };
}

/** A Publik's own follow page for `target` (its subscribe template, federation/index). */
export const publikFollowUrl = (host: string, target: string) => `https://${host}/people/${encodeURIComponent(target)}`;
