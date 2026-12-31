/**
 * "Give a friend a month": someone who supports her gives up to three
 * friends a year a month of reading everything. The supporter sends a link
 * themselves; the friend types their own address and presses "Start my
 * month" in the email they get, which also puts them on the email list. It
 * ends by itself, and they're asked once whether they'd like to support her.
 */
import { createHash, randomBytes } from "node:crypto";
import { db, newId } from "@/db/client";
import { monthMail, monthOverMail } from "@/lib/comment-mail";
import { nameOf } from "@/lib/comments";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected, emailOn } from "@/lib/email/config";
import { getsEmail } from "@/lib/email/domain";
import { fingerprint, getsEssays, signUpSupporter } from "@/lib/email/readers";
import { supportOpen } from "@/lib/support/config";
import { startReading, supports } from "@/lib/support/reading";
import type { Supporter } from "@/lib/support/supporters";
import { mayVisit } from "@/lib/visitor-limit";

/** friends a supporter can give a month to in a year */
export const FRIENDS = 3;
const YEAR_AGO = "datetime('now', '-1 year')";
const LIMITS = { visitor: 5, hour: 40, day: 150 };
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const now = () => new Date().toISOString();

type Row = { id: string; token: string; giver: string; email: string | null; started_at: string | null; ends_at: string | null; created_at: string };
export type Month = Omit<Row, "email">;

const COLUMNS = "id, token, giver, email, started_at, ends_at, created_at";

/** Whoever pays can give; not someone reading on time they had from elsewhere. */
export const canGive = (s: Supporter): boolean => s.state === "active" && s.source !== "gift" && s.source !== "apple" && emailConnected();

/** What this supporter gave in the last year. Who the friends are stays with them and her. */
export const monthsFrom = (supporter: string): Month[] =>
  (db.prepare(`SELECT ${COLUMNS} FROM friend_months WHERE supporter_id = ? AND datetime(created_at) > ${YEAR_AGO} ORDER BY created_at`).all(supporter) as Row[]).map((r) => ({ id: r.id, token: r.token, giver: r.giver, started_at: r.started_at, ends_at: r.ends_at, created_at: r.created_at }));

/** All three cards at once, so the name is asked for once. */
export function giveMonth(s: Supporter, name: unknown): "ok" | "name" | "none" {
  const giver = nameOf(name);
  if (!giver) return "name";
  if (!canGive(s) || monthsFrom(s.id).length >= FRIENDS) return "none";
  const add = db.prepare("INSERT INTO friend_months (id, token, supporter_id, giver) VALUES (?, ?, ?, ?)");
  for (let n = monthsFrom(s.id).length; n < FRIENDS; n++) add.run(newId() + newId(), randomBytes(18).toString("base64url"), s.id, giver);
  return "ok";
}

/** The picture on the card for a month: from one of her newest essays, a different one on each. */
export function monthPictures(count: number): (string | null)[] {
  const covers = (db.prepare("SELECT cover_media_id AS id FROM posts WHERE kind = 'article' AND published_at IS NOT NULL AND archived_at IS NULL AND visibility = 'public' AND cover_media_id IS NOT NULL ORDER BY published_at DESC LIMIT 6").all() as { id: string }[]).map((c) => c.id);
  return Array.from({ length: count }, (_, i) => (covers.length ? covers[i % covers.length] : null));
}
/** The one on the friend's page is the one the supporter saw on the card they sent. */
export function pictureOf(month: Month): string | null {
  const from = db.prepare("SELECT supporter_id AS id FROM friend_months WHERE id = ?").get(month.id) as { id: string } | undefined;
  const all = from ? monthsFrom(from.id).map((m) => m.id) : [];
  return monthPictures(FRIENDS)[Math.max(0, all.indexOf(month.id))] ?? null;
}

export function monthByToken(token: string): Month | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM friend_months WHERE token = ?`).get(token) as Row | undefined;
  return row ? { id: row.id, token: row.token, giver: row.giver, started_at: row.started_at, ends_at: row.ends_at, created_at: row.created_at } : null;
}

export type MonthAnswer = "check" | "address" | "nomail" | "taken" | "had" | "wait" | "failed";

/** The friend asks for it with their own address. */
export async function askForMonth(token: string, rawEmail: string, ip: string): Promise<MonthAnswer> {
  const month = monthByToken(token);
  if (!month || month.started_at) return "taken";
  const email = cleanEmail(rawEmail);
  if (!email) return "address";
  if (!mayVisit("month", ip, LIMITS)) return "wait";
  if (!(await getsEmail(email))) return "nomail";
  const secret = randomBytes(24).toString("base64url");
  db.prepare("UPDATE friend_months SET asked_email = ?, secret_hash = ? WHERE id = ? AND started_at IS NULL").run(email, digest(secret), month.id);
  return (await monthMail(email, secret, month.giver, emailOn(), pictureOf(month))) ? "check" : "failed";
}

/** "Start my month". Only here is an address put on her list, by the one who owns it. */
export async function startMonth(secret: string): Promise<{ until: string } | "had" | null> {
  const row = db.prepare(`SELECT ${COLUMNS}, asked_email FROM friend_months WHERE secret_hash = ?`).get(digest(secret)) as (Row & { asked_email: string | null }) | undefined;
  if (!row) return null;
  if (row.started_at) return row.ends_at! > now() ? { until: row.ends_at! } : null;
  const email = row.asked_email!;
  const mark = fingerprint(email);
  // one month a person, and none for someone who can read everything already
  if (supports(email) || db.prepare("SELECT 1 FROM friend_months WHERE address = ?").get(mark)) return "had";
  const until = new Date();
  until.setUTCMonth(until.getUTCMonth() + 1);
  db.prepare("UPDATE friend_months SET email = ?, address = ?, asked_email = NULL, started_at = ?, ends_at = ? WHERE id = ?").run(email, mark, now(), until.toISOString(), row.id);
  signUpSupporter(email);
  await startReading(email);
  return { until: until.toISOString() };
}

/** For her: who gave a month to whom. */
export const allMonths = (): Row[] => db.prepare(`SELECT ${COLUMNS} FROM friend_months WHERE started_at IS NOT NULL ORDER BY started_at DESC`).all() as Row[];

/** Over: they're asked once, and the address goes from here. */
export async function endMonths(): Promise<void> {
  const over = db.prepare(`SELECT ${COLUMNS} FROM friend_months WHERE email IS NOT NULL AND ends_at <= ?`).all(now()) as Row[];
  for (const m of over) {
    db.prepare("UPDATE friend_months SET email = NULL WHERE id = ?").run(m.id);
    // they support her themselves by now
    if (supports(m.email!)) continue;
    await monthOverMail(m.email!, m.id, m.giver, supportOpen(), getsEssays(m.email!));
  }
}
