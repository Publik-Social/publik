/**
 * Readers who support her with money. Those who came from Substack are in
 * the same table and end here too, but lib/support/moved.ts follows their
 * payments. For everyone else Mollie holds the truth about
 * payments; these rows follow it.
 *
 * - Mollie only tells us a payment's id. We look the payment up ourselves,
 *   so a made-up message to the webhook can't change anything.
 * - Everything that talks to Mollie about a supporter runs one at a time
 *   (oneAtATime): the webhook and the reader's return page often arrive
 *   together, and must not start two repeating payments.
 * - Mollie doesn't say when it gives up on a repeating payment, and a
 *   message can get lost, so checkSupport asks once an hour.
 */
import { randomBytes } from "node:crypto";
import { db, newId } from "@/db/client";
import { cleanEmail } from "@/lib/email/address";
import { hasCommunity } from "@/lib/community";
import { emailConnected, siteHost, siteOrigin } from "@/lib/email/config";
import type { Letter } from "@/lib/email/letter";
import { sendOne } from "@/lib/email/lettermint";
import { countSent } from "@/lib/email/usage";
import { getProfile } from "@/lib/profile";
import { getSetting, setSetting } from "@/lib/settings";
import { priceCents, supportMode, supportReady, supportSettings, webhookUrl, type Mode, type Period } from "@/lib/support/config";
import { endedLetter, failedLetter, receiptLetter, thanksLetter } from "@/lib/support/letters";
import { broughtAt, checkMoved } from "@/lib/support/moved";
import * as mollie from "@/lib/support/mollie";
import { cancelAtPeriodEnd, endOf, stripeMode } from "@/lib/support/stripe";

export type SupporterState = "pending" | "active" | "cancelled" | "ended";
export type Supporter = {
  id: string;
  /** mollie, or how they paid for her Substack (lib/support/moved.ts) */
  source: "mollie" | "stripe" | "apple" | "gift";
  mode: Mode;
  email: string;
  /** 0 = not known: a discount, or someone who doesn't pay here */
  amount_cents: number;
  currency: string;
  period: Period;
  state: SupporterState;
  token: string;
  customer_id: string;
  first_payment_id: string;
  subscription_id: string | null;
  started_at: string | null;
  paid_until: string | null;
  cancelled_at: string | null;
  warned_at: string | null;
  refund_owed: number;
  fee_percent: number;
  told_at: string | null;
  created_at: string;
};
type PaymentRow = { id: string; supporter_id: string; status: string; amount_cents: number; returned_cents: number; paid_at: string | null };

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** a checkout nobody finished is forgotten after this */
const PENDING_MS = 14 * DAY;
/** a bank payment can take days to arrive, so an unpaid period isn't news at once */
const LATE_MS = 2 * DAY;
/** the legal time to change your mind, counted from the day after */
const REGRET_DAYS = 14;

const now = () => new Date().toISOString();
const byId = (id: string) => db.prepare("SELECT * FROM supporters WHERE id = ?").get(id) as Supporter | undefined;

export function supporterByToken(token: string): Supporter | null {
  return (db.prepare("SELECT * FROM supporters WHERE token = ?").get(token) as Supporter | undefined) ?? null;
}

/** Test payments only count while she tests, at Mollie and at Stripe each by its own key. */
const CURRENT = "((source = 'mollie' AND mode = ?) OR (source <> 'mollie' AND mode = ?))";
const modeFor = (s: Supporter) => (s.source === "mollie" ? supportMode() : stripeMode());

/** Everyone who has paid at least once, or came along from Substack, newest first. */
export function listSupporters(): Supporter[] {
  return db.prepare(`SELECT * FROM supporters WHERE ${CURRENT} AND state <> 'pending' ORDER BY started_at DESC`).all(supportMode(), stripeMode()) as Supporter[];
}

/** The real ones, for the download, whatever is connected now. */
export const listLive = () => db.prepare("SELECT * FROM supporters WHERE mode = 'live' AND state <> 'pending' ORDER BY started_at DESC").all() as Supporter[];

export const countActive = () =>
  (db.prepare(`SELECT COUNT(*) AS n FROM supporters WHERE ${CURRENT} AND state = 'active'`).get(supportMode(), stripeMode()) as { n: number }).n;

/** Those whose payments only the Mollie key can stop. */
export const countAtMollie = (mode: Mode) =>
  (db.prepare("SELECT COUNT(*) AS n FROM supporters WHERE source = 'mollie' AND mode = ? AND state = 'active'").get(mode) as { n: number }).n;

/**
 * Whether an essay can be for supporters: "test" while only she can pay,
 * "moved" when the only ones are readers from Substack.
 */
export function essaysForSupporters(): Mode | "moved" | null {
  if (supportReady()) return supportMode();
  return broughtAt() && hasCommunity() && emailConnected() ? "moved" : null;
}

/** The same day next month or year; the 31st becomes the last day of a shorter month. */
export function nextDate(from: string, period: Period): string {
  const d = new Date(from);
  const date = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (period === "year" ? 12 : 1));
  d.setUTCDate(Math.min(date, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString();
}

/** Until when they can take it all back, or null when that time is over. */
export function regretUntil(s: Supporter, at = Date.now()): string | null {
  if (!s.started_at || (s.state !== "active" && s.state !== "cancelled")) return null;
  const first = db.prepare("SELECT returned_cents FROM support_payments WHERE id = ?").get(s.first_payment_id) as { returned_cents: number } | undefined;
  if (!first || first.returned_cents > 0) return null;
  const end = new Date(s.started_at);
  end.setUTCHours(24 * (REGRET_DAYS + 1), 0, 0, 0);
  return at < end.getTime() ? new Date(end.getTime() - 1).toISOString() : null;
}

const queue = ((globalThis as { __publikSupport?: { last: Promise<unknown> } }).__publikSupport ??= { last: Promise.resolve() });
function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.last.then(work, work);
  queue.last = run.catch(() => undefined);
  return run;
}

/** The payment already happened, so an email that fails is only logged. */
async function mail(s: Supporter, letter: Letter, key: string): Promise<void> {
  const result = await sendOne({ to: s.email, key: `support:${key}`, ...letter });
  if (result.ok) countSent(1);
  else if (result.why !== "conflict") console.error("[support] email not sent:", result.detail);
}

/* ---- starting ---- */

const PER_IP = 10;
const TOTAL = 200;
const hits: { ip: string; at: number }[] = ((globalThis as { __publikSupportHits?: { ip: string; at: number }[] }).__publikSupportHits ??= []);
function allowed(ip: string): boolean {
  while (hits.length && hits[0].at < Date.now() - HOUR) hits.shift();
  if (hits.length >= TOTAL || hits.filter((h) => h.ip === ip).length >= PER_IP) return false;
  hits.push({ ip, at: Date.now() });
  return true;
}

export type StartResult = { url: string } | { error: "address" | "amount" | "wait" | "off" | "failed" };

/** Make the first payment at Mollie and return the address to pay at. */
export async function startSupport(rawEmail: string, monthly: number, period: Period, ip: string, /** the essay they want to read on in */ read: string | null = null): Promise<StartResult> {
  const mode = supportMode();
  if (!mode || !supportReady()) return { error: "off" };
  const settings = supportSettings();
  const email = cleanEmail(rawEmail);
  if (!email) return { error: "address" };
  if (!settings.amounts.includes(monthly) || (period !== "month" && !(period === "year" && settings.yearly))) return { error: "amount" };
  if (!allowed(ip)) return { error: "wait" };

  const token = randomBytes(24).toString("base64url");
  const cents = priceCents(monthly, period);
  try {
    const customer = await mollie.createCustomer(email);
    const payment = await mollie.createFirstPayment({
      customerId: customer.id,
      cents,
      description: `Support for ${getProfile().name}`,
      redirectUrl: `${siteOrigin()}/support/${token}${read ? `?read=${encodeURIComponent(read)}` : ""}`,
    });
    const url = payment._links.checkout?.href;
    if (!url) throw new Error("Mollie returned no checkout link");
    db.prepare(
      "INSERT INTO supporters (id, mode, email, amount_cents, period, state, token, customer_id, first_payment_id) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
    ).run(newId() + newId(), mode, email, cents, period, token, customer.id, payment.id);
    return { url };
  } catch (error) {
    console.error("[support] checkout not started:", error);
    return { error: "failed" };
  }
}

/* ---- following payments ---- */

/** Look a payment up at Mollie and act on what changed. Throws when it should be tried again. */
export function syncPayment(paymentId: string): Promise<void> {
  return oneAtATime(async () => {
    let payment: mollie.MolliePayment;
    try {
      payment = await mollie.getPayment(paymentId);
    } catch (error) {
      if (error instanceof mollie.MollieError && error.status === 404) return;
      throw error;
    }
    await apply(payment);
  });
}

async function apply(p: mollie.MolliePayment): Promise<void> {
  // each supporter has a Mollie customer of their own
  const s = p.customerId ? (db.prepare("SELECT * FROM supporters WHERE customer_id = ?").get(p.customerId) as Supporter | undefined) : undefined;
  if (!s) return;
  const before = db.prepare("SELECT * FROM support_payments WHERE id = ?").get(p.id) as PaymentRow | undefined;
  const returned = mollie.centsOf(p.amountRefunded) + mollie.centsOf(p.amountChargedBack);
  if (before?.status === p.status && before.returned_cents === returned) return;

  const cents = mollie.centsOf(p.amount);
  const paidAt = p.paidAt ?? p.createdAt;
  const save = () =>
    db
      .prepare(
        "INSERT INTO support_payments (id, supporter_id, status, amount_cents, returned_cents, paid_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status = excluded.status, returned_cents = excluded.returned_cents, paid_at = excluded.paid_at",
      )
      .run(p.id, s.id, p.status, cents, returned, p.status === "paid" ? paidAt : null);

  const newlyPaid = p.status === "paid" && before?.status !== "paid";
  if (newlyPaid && p.id === s.first_payment_id && s.state === "pending") {
    const until = nextDate(paidAt, s.period);
    // one may be there already, if the server stopped right after making it
    const sub = (await mollie.runningSubscription(s.customer_id)) ?? (await mollie.createSubscription({
      customerId: s.customer_id,
      cents: s.amount_cents,
      period: s.period,
      startDate: until.slice(0, 10),
      description: `Support for ${getProfile().name}, ${siteHost()}`,
      once: `subscription-${p.id}`,
    }));
    db.prepare("UPDATE supporters SET state = 'active', subscription_id = ?, started_at = ?, paid_until = ? WHERE id = ?").run(sub.id, paidAt, until, s.id);
    save();
    await mail(s, thanksLetter(byId(s.id)!, p.id, paidAt), `paid:${p.id}`);
    return;
  }
  if (newlyPaid && p.id !== s.first_payment_id) {
    const until = nextDate(p.createdAt, s.period);
    db.prepare("UPDATE supporters SET paid_until = MAX(COALESCE(paid_until, ''), ?), warned_at = NULL WHERE id = ?").run(until, s.id);
    save();
    await mail(s, receiptLetter(byId(s.id)!, cents, p.id, paidAt), `paid:${p.id}`);
    return;
  }
  save();
  // she paid it back in Mollie herself
  if (p.id === s.first_payment_id && returned >= cents) markRefunded(s.id);
  // Mollie tries a failed payment again for some days: one email about it is enough
  if (p.status === "failed" && p.id !== s.first_payment_id && s.state === "active" && !s.warned_at) {
    db.prepare("UPDATE supporters SET warned_at = ? WHERE id = ?").run(now(), s.id);
    await mail(s, failedLetter(s), `failed:${p.id}`);
  }
}

/** Fresh from Mollie when they come back from paying, in case the webhook is slower. */
export async function refreshPending(s: Supporter): Promise<Supporter> {
  if (s.state !== "pending" || s.mode !== supportMode()) return s;
  try {
    await syncPayment(s.first_payment_id);
  } catch (error) {
    console.error("[support] couldn't check a payment:", error);
  }
  return byId(s.id) ?? s;
}

/** "open" while Mollie is waiting for them, "failed" when that payment is over. */
export function firstPaymentStatus(s: Supporter): "open" | "failed" | "paid" {
  const row = db.prepare("SELECT status FROM support_payments WHERE id = ?").get(s.first_payment_id) as { status: string } | undefined;
  if (row?.status === "paid") return "paid";
  return row && ["failed", "canceled", "expired"].includes(row.status) ? "failed" : "open";
}

/* ---- ending ---- */

export type EndResult = "ok" | "gone" | "failed";

async function stop(s: Supporter): Promise<void> {
  if (s.source === "stripe") {
    const sub = await cancelAtPeriodEnd(s.customer_id);
    db.prepare("UPDATE supporters SET state = 'cancelled', cancelled_at = ?, paid_until = COALESCE(?, paid_until) WHERE id = ? AND state = 'active'").run(now(), endOf(sub), s.id);
    return;
  }
  if (s.subscription_id) await mollie.stopSubscription(s.customer_id, s.subscription_id);
  db.prepare("UPDATE supporters SET state = 'cancelled', cancelled_at = ? WHERE id = ? AND state = 'active'").run(now(), s.id);
}

/** No more charges. What they already paid for runs to its end. */
export function cancelSupport(token: string, by: "reader" | "writer" = "reader"): Promise<EndResult> {
  return oneAtATime(async () => {
    const s = supporterByToken(token);
    if (!s || s.mode !== modeFor(s)) return "gone";
    if (s.state !== "active") return s.state === "pending" ? "gone" : "ok";
    try {
      await stop(s);
    } catch (error) {
      console.error("[support] couldn't cancel:", error);
      return "failed";
    }
    await mail(s, endedLetter(s, by === "reader" ? "cancelled" : "stopped"), `ended:${s.id}`);
    return "ok";
  });
}

/** Changed their mind within 14 days: cancel, and pay everything back. */
export function withdrawSupport(token: string): Promise<EndResult> {
  return oneAtATime(async () => {
    const s = supporterByToken(token);
    if (!s || s.mode !== supportMode() || !regretUntil(s)) return "gone";
    try {
      if (s.state === "active") await stop(s);
    } catch (error) {
      console.error("[support] couldn't cancel:", error);
      return "failed";
    }
    db.prepare("UPDATE supporters SET state = 'ended', paid_until = ?, refund_owed = 1 WHERE id = ?").run(now(), s.id);
    const paid = await payBack(s);
    await mail(s, endedLetter(s, paid ? "refunded" : "refund-later"), `withdrawn:${s.id}`);
    return "ok";
  });
}

/** False when Mollie said no, most often because her balance there is too low. */
async function payBack(s: Supporter): Promise<boolean> {
  try {
    await mollie.refund(s.first_payment_id, s.amount_cents, `Refund: support for ${getProfile().name}`);
  } catch (error) {
    console.error("[support] refund not made:", error);
    return false;
  }
  db.prepare("UPDATE supporters SET refund_owed = 0 WHERE id = ?").run(s.id);
  db.prepare("UPDATE support_payments SET returned_cents = amount_cents WHERE id = ?").run(s.first_payment_id);
  return true;
}

export function retryRefund(id: string): Promise<boolean> {
  return oneAtATime(async () => {
    const s = byId(id);
    return s?.refund_owed && s.mode === supportMode() ? payBack(s) : false;
  });
}

/** She paid it back herself, in Mollie or some other way. */
export function markRefunded(id: string): void {
  db.prepare("UPDATE supporters SET refund_owed = 0 WHERE id = ?").run(id);
}

/** Stop every repeating payment. Returns how many couldn't be stopped. */
export async function stopEveryone(): Promise<number> {
  let left = 0;
  for (const s of listSupporters()) {
    if (s.state === "active" && (await cancelSupport(s.token, "writer")) !== "ok") left++;
  }
  return left;
}

/* ---- connecting ---- */

/**
 * Whether this key can look after the people who already support her: a key
 * from another Mollie account can't see, or stop, their payments.
 */
export async function keyKnowsSupporters(key: string, mode: Mode): Promise<boolean> {
  const s = db.prepare("SELECT * FROM supporters WHERE source = 'mollie' AND mode = ? AND state = 'active' AND subscription_id IS NOT NULL LIMIT 1").get(mode) as Supporter | undefined;
  if (!s) return true;
  try {
    await mollie.getSubscription(s.customer_id, s.subscription_id!, key);
    return true;
  } catch (error) {
    if (error instanceof mollie.MollieError && (error.status === 404 || error.status === 403)) return false;
    throw error;
  }
}

/** After a move to a new address: have Mollie report payments there. */
async function followAddress(mode: Mode): Promise<void> {
  const url = webhookUrl();
  if (!url || getSetting(`support_reports_${mode}`) === url) return;
  for (const s of listSupporters()) {
    if (s.source === "mollie" && s.state === "active" && s.subscription_id) await mollie.moveSubscription(s.customer_id, s.subscription_id);
  }
  setSetting(`support_reports_${mode}`, url);
}

/* ---- once an hour ---- */

const clock = ((globalThis as { __publikSupportClock?: { next: number } }).__publikSupportClock ??= { next: 0 });

export async function checkSupport(paused: boolean, at = Date.now()): Promise<void> {
  await checkMoved(paused, at);
  const mode = supportMode();
  if (at < clock.next) return;
  clock.next = at + HOUR;
  const ago = (ms: number) => new Date(at - ms).toISOString();

  db.prepare("UPDATE supporters SET state = 'ended' WHERE state = 'cancelled' AND paid_until < ?").run(ago(0));
  if (!mode) return;

  const attempt = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      console.error("[support] check:", error);
    }
  };
  await attempt(() => followAddress(mode));

  // paid, but the message never came
  const waiting = db.prepare("SELECT * FROM supporters WHERE mode = ? AND state = 'pending' ORDER BY created_at DESC LIMIT 50").all(mode) as Supporter[];
  for (const s of waiting) if (firstPaymentStatus(s) === "open") await attempt(() => syncPayment(s.first_payment_id));
  db.prepare("DELETE FROM supporters WHERE state = 'pending' AND created_at < ?").run(ago(PENDING_MS));

  // the next payment is late: catch up, and see whether Mollie has given up
  const late = db.prepare("SELECT * FROM supporters WHERE source = 'mollie' AND mode = ? AND state = 'active' AND paid_until < ? ORDER BY paid_until LIMIT 50").all(mode, ago(LATE_MS)) as Supporter[];
  for (const s of late) {
    await attempt(() =>
      oneAtATime(async () => {
        for (const p of (await mollie.customerPayments(s.customer_id)).reverse()) await apply(p);
        if (!s.subscription_id) return;
        const sub = await mollie.getSubscription(s.customer_id, s.subscription_id);
        if (sub.status === "active" || sub.status === "pending") return;
        const ended = db.prepare("UPDATE supporters SET state = 'ended' WHERE id = ? AND state = 'active'").run(s.id);
        if (ended.changes) await mail(s, endedLetter(s, "unpaid"), `ended:${s.id}`);
      }),
    );
  }
}
