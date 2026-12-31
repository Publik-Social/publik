/**
 * Reading as a supporter. There is no account: they type the email address
 * they support with, a link goes there (15 minutes, once), and that browser
 * reads everything for 90 days. Whether the address still supports her is
 * looked up on every visit, so access ends with what they paid for.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { getArticleBySlug, type ArticleRow } from "@/lib/articles";
import { cleanEmail } from "@/lib/email/address";
import { siteHost, siteOrigin } from "@/lib/email/config";
import { noteLetter } from "@/lib/email/letter";
import { sendOne } from "@/lib/email/lettermint";
import { countSent } from "@/lib/email/usage";
import { networkOf } from "@/lib/login-limit";
import { getProfile } from "@/lib/profile";
import { supportMode } from "@/lib/support/config";
import { stripeMode } from "@/lib/support/stripe";

const COOKIE = "publik_reader";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const LINK_MS = 15 * MINUTE;
const SESSION_MS = 90 * DAY;

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const now = () => later(0);

/**
 * Who may read: anyone whose support runs, and anyone who cancelled, until
 * what they paid for is over. Test payments count while she is testing.
 */
const MAY_READ = `(s.mode = 'live' OR s.mode = CASE s.source WHEN 'mollie' THEN ? ELSE ? END) AND (s.state = 'active' OR (s.state = 'cancelled' AND s.paid_until > ?))`;

/** Someone a supporter gave a month to (lib/support/months), while it runs. */
const HAS_MONTH = "SELECT 1 FROM friend_months m WHERE m.ends_at > ? AND m.email =";

export const supports = (email: string): boolean =>
  db.prepare(`SELECT 1 FROM supporters s WHERE s.email = ? AND ${MAY_READ} LIMIT 1`).get(email, supportMode(), stripeMode(), now()) != null || db.prepare(`${HAS_MONTH} ? LIMIT 1`).get(now(), email) != null;

/** Email readers who are supporters: they get the whole essay. */
export function supportingReaders(): string[] {
  const rows = db
    .prepare(`SELECT r.id FROM email_readers r WHERE r.state = 'confirmed' AND (EXISTS (SELECT 1 FROM supporters s WHERE s.email = r.email AND ${MAY_READ}) OR EXISTS (${HAS_MONTH} r.email))`)
    .all(supportMode(), stripeMode(), now(), now()) as { id: string }[];
  return rows.map((r) => r.id);
}

/** The address this browser reads as a supporter with, or null. */
export async function readingAs(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = db.prepare("SELECT email FROM reading_sessions WHERE token_hash = ? AND expires_at > ?").get(digest(token), now()) as { email: string } | undefined;
  return row && supports(row.email) ? row.email : null;
}

/** From here on this browser reads as `email`. Only in a server action: it sets a cookie. */
export async function startReading(email: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM reading_sessions WHERE expires_at <= ?").run(now());
  db.prepare("INSERT INTO reading_sessions (token_hash, email, expires_at) VALUES (?, ?, ?)").run(digest(token), email, later(SESSION_MS));
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_MS / 1000 });
}

export async function stopReading(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db.prepare("DELETE FROM reading_sessions WHERE token_hash = ?").run(digest(token));
  jar.delete(COOKIE);
}

/** The essay a reader came from, if it's one for supporters. */
export function essayForSupporters(slug: unknown): ArticleRow | null {
  const article = typeof slug === "string" && slug ? getArticleBySlug(slug) : null;
  return article?.rest_html != null && article.visibility === "public" ? article : null;
}

/* ---- the link by email ---- */

const HOUR = 60 * MINUTE;
const LIMITS = { ip: 10, email: 3, total: 200 };
type Hit = { ip: string; email: string; at: number };
const hits: Hit[] = ((globalThis as { __publikReadingHits?: Hit[] }).__publikReadingHits ??= []);

/** False when this reader, or everyone together, has asked too often in the last hour. */
export function mayAsk(ip: string): boolean {
  while (hits.length && hits[0].at < Date.now() - HOUR) hits.shift();
  const from = networkOf(ip);
  return hits.length < LIMITS.total && hits.filter((h) => h.ip === from).length < LIMITS.ip;
}

/**
 * Email a link if this address supports her. Runs after the answer has gone
 * out, and nothing comes back: whoever asks must not learn who supports her.
 */
export async function sendReadingLink(rawEmail: string, slug: string, ip: string): Promise<void> {
  const email = cleanEmail(rawEmail);
  if (!email) return;
  const asked = hits.filter((h) => h.email === email).length;
  hits.push({ ip: networkOf(ip), email, at: Date.now() });
  if (asked >= LIMITS.email || !supports(email)) return;

  const token = randomBytes(32).toString("base64url");
  // a day longer than it works, so an old link can still say where to get a new one
  db.prepare("DELETE FROM reading_links WHERE expires_at < ?").run(later(-DAY));
  db.prepare("INSERT INTO reading_links (token_hash, email, slug, expires_at) VALUES (?, ?, ?, ?)").run(digest(token), email, essayForSupporters(slug)?.slug ?? null, later(LINK_MS));
  const name = getProfile().name;
  const result = await sendOne({
    to: email,
    key: `reading:${digest(token).slice(0, 40)}`,
    ...noteLetter({
      subject: `Your link to read ${name}`,
      kicker: "For supporters",
      title: "Read on.",
      paragraphs: [`This opens every essay on ${siteHost()} in the browser you use now, and it stays open there for 90 days.`],
      button: { label: "Open the essays", url: `${siteOrigin()}/support/read/${token}` },
      small: "The link works once, for 15 minutes. If you didn’t ask for it, ignore this email.",
    }),
  });
  if (result.ok) countSent(1);
  else console.error("[support] reading link not sent:", result.detail);
}

/** Use a link. Null when it is too old, used or made up. */
export function spendReadingLink(token: string): { email: string; slug: string | null } | null {
  const row = db.prepare("DELETE FROM reading_links WHERE token_hash = ? AND expires_at > ? RETURNING email, slug").get(digest(token), now()) as { email: string; slug: string | null } | undefined;
  return row && supports(row.email) ? row : null;
}
