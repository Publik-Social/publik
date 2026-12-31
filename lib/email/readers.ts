/**
 * The people who get her essays by email. Signing up takes two steps: they
 * type an address, then confirm from the email sent to it, so nobody can
 * sign someone else up. The list is hers and is in "Download everything".
 */
import { createHmac, randomBytes } from "node:crypto";
import { db, newId } from "@/db/client";
import { cleanEmail } from "@/lib/email/address";
import { cameFrom } from "@/lib/email/came-from";
import { emailOn } from "@/lib/email/config";
import { getsEmail } from "@/lib/email/domain";
import { confirmLetter } from "@/lib/email/letter";
import { sendOne } from "@/lib/email/lettermint";
import { countSent } from "@/lib/email/usage";
import { welcomeOn } from "@/lib/email/welcome-text";
import { getSetting, setSetting } from "@/lib/settings";
import { mayVisit } from "@/lib/visitor-limit";

export type ReaderState = "pending" | "confirmed" | "unsubscribed" | "bounced" | "complained";
export type Reader = { id: string; email: string; confirmed_at: string | null };

const token = () => randomBytes(24).toString("base64url");
const now = () => new Date().toISOString();
/** People who sign up get the welcome email; a list she brings doesn't. */
const welcomeDue = () => (welcomeOn() ? now() : null);

/** an address gets at most one confirmation email in this time, and each next wait is about twice as long */
const RESEND_MS = 15 * 60_000;
/** unconfirmed addresses are deleted after this */
const PENDING_MS = 7 * 24 * 60 * 60_000;

/* Enough to stop a bot from using the form to send email to strangers, or from
   using up the month's emails, which her essays need. */
const LIMITS = { visitor: 5, hour: 100, day: 300 };

export type SignupResult = "sent" | "address" | "nomail" | "wait" | "off" | "failed";

/**
 * Ask for essays by email. "sent" is also the answer when the address is
 * already on the list, so the form can't be used to find out who reads her.
 */
export async function requestSignup(raw: string, ip: string, /** the page they were on */ path?: string): Promise<SignupResult> {
  if (!emailOn()) return "off";
  const email = cleanEmail(raw);
  if (!email) return "address";
  if (!mayVisit("essays", ip, LIMITS)) return "wait";
  // asked before looking her list up, so nothing comes between that and adding them
  if (!db.prepare("SELECT 1 FROM email_readers WHERE email = ?").get(email) && !(await getsEmail(email))) return "nomail";

  const existing = db.prepare("SELECT id, state, confirm_sent_at, created_at FROM email_readers WHERE email = ?").get(email) as
    | { id: string; state: ReaderState; confirm_sent_at: string | null; created_at: string }
    | undefined;
  if (existing?.state === "confirmed" || existing?.state === "complained") return "sent";
  if (existing?.confirm_sent_at) {
    const last = Date.parse(existing.confirm_sent_at);
    if (Date.now() - last < Math.max(RESEND_MS, last - Date.parse(existing.created_at))) return "sent";
  }

  const confirm = token();
  const id = existing?.id ?? newId() + newId();
  if (existing) {
    db.prepare("UPDATE email_readers SET state = 'pending', confirm_token = ?, confirm_sent_at = ? WHERE id = ?").run(confirm, now(), id);
  } else {
    db.prepare(
      "INSERT INTO email_readers (id, email, state, confirm_token, leave_token, confirm_sent_at, came_from) VALUES (?, ?, 'pending', ?, ?, ?, ?)",
    ).run(id, email, confirm, token(), now(), cameFrom(path));
  }
  const result = await sendOne({ to: email, key: `confirm:${confirm}`, ...confirmLetter(confirm) });
  if (!result.ok) {
    console.error("[email] confirmation not sent:", result.detail);
    // let them try again at once
    db.prepare("UPDATE email_readers SET confirm_sent_at = NULL WHERE id = ?").run(id);
    return "failed";
  }
  countSent(1);
  return "sent";
}

/** Whether new essays go to this address. */
export const getsEssays = (email: string): boolean => emailOn() && db.prepare("SELECT 1 FROM email_readers WHERE email = ? AND state = 'confirmed'").get(email) != null;

/**
 * Sign a supporter up without the confirmation email: they pay with this
 * address, or opened a link sent to it, and they ticked the box or pressed the
 * button for it. False when they stay off the list: they marked it as spam.
 */
export function signUpSupporter(email: string): boolean {
  if (!emailOn()) return false;
  const row = db.prepare("SELECT id, state FROM email_readers WHERE email = ?").get(email) as { id: string; state: ReaderState } | undefined;
  if (row?.state === "confirmed") return true;
  if (row?.state === "complained") return false;
  if (row) {
    db.prepare("UPDATE email_readers SET state = 'confirmed', confirm_token = NULL, confirmed_at = ?, left_at = NULL, welcome_due = ? WHERE id = ?").run(now(), welcomeDue(), row.id);
    return true;
  }
  db.prepare("INSERT INTO email_readers (id, email, state, leave_token, confirmed_at, welcome_due) VALUES (?, ?, 'confirmed', ?, ?, ?)").run(newId() + newId(), email, token(), now(), welcomeDue());
  return true;
}

/** A supporter stops essays by email from their own page. */
export function leaveByEmail(email: string): void {
  const row = db.prepare("SELECT id FROM email_readers WHERE email = ? AND state = 'confirmed'").get(email) as { id: string } | undefined;
  if (row) forget(row.id);
}

/** The link in the confirmation email. True also when it was used before. */
export function confirmReader(confirmToken: string): boolean {
  const row = db.prepare("SELECT id, state FROM email_readers WHERE confirm_token = ?").get(confirmToken) as
    | { id: string; state: ReaderState }
    | undefined;
  if (!row) return false;
  if (row.state === "confirmed") return true;
  if (row.state !== "pending") return false;
  db.prepare("UPDATE email_readers SET state = 'confirmed', confirmed_at = ?, left_at = NULL, welcome_due = ? WHERE id = ?").run(now(), welcomeDue(), row.id);
  return true;
}

/** A fingerprint of an address, made with a key only this Publik has: the address can't be read from it. */
export function fingerprint(email: string): string {
  let key = getSetting("email_left_key");
  if (!key) setSetting("email_left_key", (key = randomBytes(32).toString("hex")));
  return createHmac("sha256", key).update(email).digest("base64url");
}

/** The address goes. Its fingerprint stays, so a list she brings later can't sign the person up again. */
function forget(id: string): void {
  const row = db.prepare("SELECT email FROM email_readers WHERE id = ? AND state <> 'unsubscribed'").get(id) as { email: string | null } | undefined;
  if (!row) return;
  db.prepare("UPDATE email_readers SET state = 'unsubscribed', email = NULL, left_hash = ?, confirm_token = NULL, left_at = ? WHERE id = ?").run(
    row.email && fingerprint(row.email),
    now(),
    id,
  );
}

export function readerByLeaveToken(leaveToken: string): { id: string; state: ReaderState } | null {
  const row = db.prepare("SELECT id, state FROM email_readers WHERE leave_token = ?").get(leaveToken) as
    | { id: string; state: ReaderState }
    | undefined;
  return row ?? null;
}

/** The unsubscribe link. The address is deleted; false when the link is unknown. */
export function leave(leaveToken: string): boolean {
  const reader = readerByLeaveToken(leaveToken);
  if (!reader) return false;
  forget(reader.id);
  return true;
}

/** She takes someone off the list in Settings. */
export function removeReader(id: string): void {
  forget(id);
}

export type ListedReader = { email: string; since: string | null };
export type ListCheck = { fresh: ListedReader[]; here: number; left: number };

/** What bringing these people would do. `left`: they unsubscribed, bounced, marked it as spam, or she removed them. */
export function checkList(people: ListedReader[]): ListCheck {
  const known = new Map((db.prepare("SELECT email, state FROM email_readers WHERE email IS NOT NULL").all() as { email: string; state: ReaderState }[]).map((r) => [r.email, r.state]));
  const gone = new Set((db.prepare("SELECT left_hash FROM email_readers WHERE left_hash IS NOT NULL").all() as { left_hash: string }[]).map((r) => r.left_hash));
  const out: ListCheck = { fresh: [], here: 0, left: 0 };
  for (const p of people) {
    const state = known.get(p.email);
    if (state === "confirmed") out.here++;
    else if (state === "bounced" || state === "complained") out.left++;
    else if (!state && gone.size > 0 && gone.has(fingerprint(p.email))) out.left++;
    else out.fresh.push(p);
  }
  return out;
}

/** Adds people who signed up somewhere else. They aren't asked again. Returns when, to undo it with. */
export function addList(people: ListedReader[]): { at: string; added: number } {
  const at = now();
  const { fresh } = checkList(people);
  db.exec("BEGIN IMMEDIATE");
  try {
    const add = db.prepare(
      `INSERT INTO email_readers (id, email, state, leave_token, confirmed_at, imported_at) VALUES (?, ?, 'confirmed', ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET state = 'confirmed', confirm_token = NULL, confirmed_at = excluded.confirmed_at, imported_at = excluded.imported_at
       WHERE state = 'pending'`,
    );
    for (const p of fresh) add.run(newId() + newId(), p.email, token(), p.since ?? at, at);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { at, added: fresh.length };
}

/** Takes a list back out. People who left since stay as they are. */
export function undoList(at: string): void {
  db.prepare("DELETE FROM email_readers WHERE imported_at = ? AND state = 'confirmed'").run(at);
}

/** Bounces, complaints and unsubscribes that Lettermint reports. */
export function markUndeliverable(email: string, what: "bounced" | "complained" | "unsubscribed"): void {
  const row = db.prepare("SELECT id FROM email_readers WHERE email = ?").get(email.trim().toLowerCase()) as { id: string } | undefined;
  if (!row) return;
  if (what === "unsubscribed") return forget(row.id);
  db.prepare("UPDATE email_readers SET state = ?, confirm_token = NULL, left_at = ? WHERE id = ?").run(what, now(), row.id);
}

export function listReaders(): Reader[] {
  return db.prepare("SELECT id, email, confirmed_at FROM email_readers WHERE state = 'confirmed' ORDER BY confirmed_at DESC").all() as Reader[];
}

export function countReaders(): Record<ReaderState, number> {
  const counts: Record<ReaderState, number> = { pending: 0, confirmed: 0, unsubscribed: 0, bounced: 0, complained: 0 };
  for (const r of db.prepare("SELECT state, COUNT(*) AS n FROM email_readers GROUP BY state").all() as { state: ReaderState; n: number }[]) {
    counts[r.state] = r.n;
  }
  return counts;
}

/** Addresses that never confirmed are deleted after a week. */
export function dropUnconfirmed(at = new Date()): void {
  db.prepare("DELETE FROM email_readers WHERE state = 'pending' AND COALESCE(confirm_sent_at, created_at) < ?").run(
    new Date(at.getTime() - PENDING_MS).toISOString(),
  );
}
