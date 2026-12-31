/**
 * Readers who paid for her Substack (Manage > Support > From Substack).
 * Three kinds, all kept in `supporters` and told apart by `source`:
 *
 * - stripe: pays by card. The payment is in her own Stripe account and goes
 *   on by itself. Stripe holds the truth, and we look once an hour.
 * - apple: pays in Substack's iPhone app. Nobody can move that payment, so
 *   they read here until what they paid for ends, and are invited to start
 *   again. They come from the list she downloads from Substack.
 * - gift: reads for free at Substack until some day, and does here too.
 *
 * Nothing at Stripe changes until she says so, and no email goes out until
 * she sends them.
 */
import { randomBytes } from "node:crypto";
import { db, newId } from "@/db/client";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected } from "@/lib/email/config";
import { sendOne } from "@/lib/email/lettermint";
import { countSent, leftThisMonth } from "@/lib/email/usage";
import { parseCsv } from "@/lib/importing/csv";
import { getSetting, setSetting } from "@/lib/settings";
import { movedLetter } from "@/lib/support/letters";
import * as stripe from "@/lib/support/stripe";
import type { Supporter } from "@/lib/support/supporters";

const APP = "substack_app";
const FOUND = "substack_found";
const BROUGHT = "substack_brought_at";
const FEE = "substack_fee";
const TELL = "substack_tell";
const PROBLEM = "stripe_problem";
const PORTAL = "stripe_portal";
/** everything the move keeps in settings; the key itself is stripe.STRIPE_KEY */
export const MOVE_SETTINGS = [stripe.STRIPE_KEY, APP, FOUND, BROUGHT, FEE, TELL, PROBLEM, PORTAL];

const now = () => new Date().toISOString();

/* ---- looking ---- */

export type Found = {
  /** pay by card and go on paying */
  paying: number;
  /** have cancelled, and read until their time ends */
  leaving: number;
  /** Stripe has no email address for them, so they couldn't sign in here */
  noEmail: number;
  /** other payments in her Stripe account, which have nothing to do with Substack */
  other: number;
};

export function found(): Found | null {
  const raw = getSetting(FOUND);
  return raw ? (JSON.parse(raw) as Found) : null;
}

const GOES_ON = new Set(["active", "trialing", "past_due"]);
/** made by a service that takes a share of it */
const maker = (s: stripe.StripeSubscription) => stripe.appOf(s) ?? (s.application_fee_percent ? "unnamed" : null);

/** Which of the services in her Stripe account is Substack: the one with the most payments it takes 10% of. */
function substackAmong(subs: stripe.StripeSubscription[]): string | null {
  const score = new Map<string, number>();
  for (const s of subs) {
    const app = maker(s);
    if (app) score.set(app, (score.get(app) ?? 0) + (s.application_fee_percent === 10 ? 1000 : 1));
  }
  return [...score].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const ends = (s: stripe.StripeSubscription) => s.cancel_at_period_end || s.cancel_at != null;

/** Read what is in her Stripe account. Changes nothing, there or here. */
export async function lookAround(): Promise<Found> {
  const subs: stripe.StripeSubscription[] = [];
  for await (const s of stripe.runningSubscriptions()) if (GOES_ON.has(s.status)) subs.push(s);
  const app = getSetting(APP) || substackAmong(subs);
  if (app) setSetting(APP, app);
  const mine = subs.filter((s) => app && maker(s) === app);
  const reachable = mine.filter((s) => cleanEmail(stripe.emailOf(s) ?? ""));
  const leaving = reachable.filter(ends).length;
  const result: Found = { paying: reachable.length - leaving, leaving, noEmail: mine.length - reachable.length, other: subs.length - mine.length };
  setSetting(FOUND, JSON.stringify(result));
  return result;
}

/* ---- bringing them over ---- */

export const broughtAt = (): string | null => getSetting(BROUGHT) || null;

/** Put one payment into our list, or bring our list up to date with it. */
function keep(s: stripe.StripeSubscription): void {
  const email = cleanEmail(stripe.emailOf(s) ?? "");
  const here = db.prepare("SELECT * FROM supporters WHERE customer_id = ?").get(s.id) as Supporter | undefined;
  const state = !GOES_ON.has(s.status) ? "ended" : ends(s) ? "cancelled" : "active";
  if (!here && (state === "ended" || !email)) return;
  const until = stripe.endOf(s);
  const late = s.status === "past_due" ? now() : null;
  if (here) {
    db.prepare(
      `UPDATE supporters SET email = ?, amount_cents = ?, currency = ?, period = ?, state = ?, paid_until = ?, fee_percent = ?,
         cancelled_at = CASE WHEN ? = 'active' THEN NULL ELSE COALESCE(cancelled_at, ?) END,
         warned_at = CASE WHEN ? IS NULL THEN NULL ELSE COALESCE(warned_at, ?) END
       WHERE id = ?`,
    ).run(email ?? here.email, stripe.amountOf(s), s.currency, stripe.periodOf(s), state, until ?? here.paid_until, s.application_fee_percent ?? 0, state, now(), late, late, here.id);
    return;
  }
  db.prepare(
    `INSERT INTO supporters (id, source, mode, email, amount_cents, currency, period, state, token, customer_id, first_payment_id, subscription_id, started_at, paid_until, cancelled_at, warned_at, fee_percent)
     VALUES (?, 'stripe', ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?)`,
  ).run(
    newId() + newId(),
    stripe.stripeMode()!,
    email!,
    stripe.amountOf(s),
    s.currency,
    stripe.periodOf(s),
    state,
    randomBytes(24).toString("base64url"),
    s.id,
    s.id,
    stripe.isoOf(s.start_date),
    until,
    state === "cancelled" ? now() : null,
    late,
    s.application_fee_percent ?? 0,
  );
}

const busy = ((globalThis as { __publikMoved?: { sync: Promise<void> | null; fee: Promise<void> | null } }).__publikMoved ??= { sync: null, fee: null });

/** Bring our list up to date with Stripe. One at a time; whoever comes in between waits for the same one. */
export function syncMoved(): Promise<void> {
  return (busy.sync ??= sync().finally(() => {
    busy.sync = null;
  }));
}

async function sync(): Promise<void> {
  const mode = stripe.stripeMode();
  if (!mode) return;
  const app = getSetting(APP);
  const seen = new Set<string>();
  const here = db.prepare("SELECT 1 FROM supporters WHERE customer_id = ?");
  for await (const s of stripe.runningSubscriptions()) {
    seen.add(s.id);
    if ((app && maker(s) === app) || here.get(s.id)) keep(s);
  }
  // what is no longer in that list has ended
  const rows = db.prepare("SELECT customer_id FROM supporters WHERE source = 'stripe' AND mode = ? AND state <> 'ended'").all(mode) as { customer_id: string }[];
  for (const { customer_id: id } of rows) {
    if (seen.has(id)) continue;
    try {
      keep(await stripe.getSubscription(id));
    } catch (error) {
      if (!(error instanceof stripe.StripeError) || error.status !== 404) throw error;
      db.prepare("UPDATE supporters SET state = 'ended' WHERE customer_id = ?").run(id);
    }
  }
}

export async function bringOver(): Promise<void> {
  await syncMoved();
  if (!broughtAt()) setSetting(BROUGHT, now());
}

/* ---- the others, from Substack's list ---- */

export type ListResult = { apple: number; gift: number; known: number };

const plain = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");
/** a list without an end date: they keep reading for this long */
const WITHOUT_END_MS = 31 * 24 * 60 * 60_000;

/**
 * The list of paid subscribers from Substack. Whoever isn't in Stripe pays
 * in the iPhone app or reads for free, and gets the time they have left.
 * Null when the file isn't such a list. Adding the same list twice is fine.
 */
export function addSubstackList(text: string, at = Date.now()): ListResult | null {
  const rows = parseCsv(text).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [plain(k), v.trim()])));
  if (!rows.length || !("email" in rows[0]) || !("type" in rows[0] || "active_subscription" in rows[0])) return null;
  const mode = stripe.stripeMode();
  if (!mode) return null;
  const out: ListResult = { apple: 0, gift: 0, known: 0 };
  const inStripe = db.prepare("SELECT 1 FROM supporters WHERE source = 'stripe' AND mode = ? AND email = ? AND state <> 'ended'");
  const add = db.prepare(
    `INSERT INTO supporters (id, source, mode, email, amount_cents, period, state, token, customer_id, first_payment_id, started_at, paid_until, cancelled_at)
     VALUES (?, ?, ?, ?, 0, 'month', 'cancelled', ?, ?, '', ?, ?, ?)
     ON CONFLICT(customer_id) DO UPDATE SET source = excluded.source, paid_until = MAX(paid_until, excluded.paid_until), state = 'cancelled'`,
  );
  db.exec("BEGIN");
  try {
    for (const r of rows) {
      const email = cleanEmail(r.email ?? "");
      const type = plain(r.type ?? "");
      const pays = "type" in r && type ? type !== "free" : /^(true|yes|1)$/i.test(r.active_subscription ?? "");
      if (!email || !pays) continue;
      if (inStripe.get(mode, email)) {
        out.known++;
        continue;
      }
      const end = Date.parse(r.expiry ?? "");
      if (end <= at) continue;
      const source = /comp|gift/.test(type) ? "gift" : "apple";
      const since = Date.parse(r.created_at ?? r.start_date ?? "");
      add.run(newId() + newId(), source, mode, email, randomBytes(24).toString("base64url"), `substack:${mode}:${email}`, new Date(since || at).toISOString(), new Date(end || at + WITHOUT_END_MS).toISOString(), new Date(at).toISOString());
      out[source]++;
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return out;
}

/* ---- Substack's 10% ---- */

const WITH_FEE = "source = 'stripe' AND mode = ? AND state = 'active' AND fee_percent > 0";
const feeRows = () => db.prepare(`SELECT customer_id FROM supporters WHERE ${WITH_FEE}`).all(stripe.stripeMode()) as { customer_id: string }[];

async function removeOne(id: string): Promise<void> {
  const after = await stripe.removeFee(id);
  if (after.application_fee_percent) throw new stripe.StripeError(409, "the fee is still there");
  db.prepare("UPDATE supporters SET fee_percent = 0 WHERE customer_id = ?").run(id);
}

/**
 * Remove the share from every payment. The first one tells whether Stripe
 * lets us: it doesn't while Substack is still connected. The rest go on
 * after the page has answered, and again every minute until all are done.
 */
export async function startRemovingFee(): Promise<"ok" | "connected" | "failed"> {
  const [first] = feeRows();
  if (first) {
    try {
      await removeOne(first.customer_id);
    } catch (error) {
      console.error("[support] fee not removed:", error);
      return error instanceof stripe.StripeError && error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429 ? "connected" : "failed";
    }
  }
  setSetting(FEE, "going");
  return "ok";
}

export function goOnRemovingFee(): Promise<void> {
  return (busy.fee ??= (async () => {
    if (getSetting(FEE) !== "going") return;
    let failed = 0;
    for (const { customer_id } of feeRows()) {
      try {
        await removeOne(customer_id);
      } catch (error) {
        console.error("[support] fee not removed:", error);
        // Stripe is away, or refuses them all: try again in a minute
        if (++failed >= 3) return;
      }
    }
    if (!failed) setSetting(FEE, "done");
  })().finally(() => {
    busy.fee = null;
  }));
}

/* ---- telling them ---- */

const PER_MINUTE = 50;
const UNTOLD = "source <> 'mollie' AND mode = ? AND told_at IS NULL AND (state = 'active' OR (state = 'cancelled' AND paid_until > ?))";

export function startTelling(): void {
  setSetting(TELL, "1");
}

/** Every minute, a few at a time. Runs on after she has pressed the button, so someone who still signs up at Substack hears it too. */
async function tellSome(): Promise<void> {
  if (getSetting(TELL) !== "1" || !emailConnected()) return;
  const rows = db.prepare(`SELECT * FROM supporters WHERE ${UNTOLD} LIMIT ?`).all(stripe.stripeMode(), now(), PER_MINUTE) as Supporter[];
  for (const s of rows) {
    if ((leftThisMonth() ?? 1) <= 0) return;
    const result = await sendOne({ to: s.email, key: `moved:${s.id}`, ...movedLetter(s) });
    if (result.ok) countSent(1);
    else {
      console.error("[support] move email not sent:", result.detail);
      if (result.why !== "conflict" && result.why !== "refused") return;
    }
    db.prepare("UPDATE supporters SET told_at = ? WHERE id = ?").run(now(), s.id);
  }
}

/* ---- where the move stands ---- */

export type Move = {
  found: Found | null;
  brought: boolean;
  /** here now, by how they paid */
  stripe: number;
  apple: number;
  gift: number;
  /** payments Substack still takes a share of */
  withFee: number;
  fee: "" | "going" | "done";
  telling: boolean;
  untold: number;
  /** Stripe no longer accepts the key */
  keyProblem: boolean;
};

export function moveState(): Move {
  const mode = stripe.stripeMode();
  const count = (where: string, ...params: (string | null)[]) => (db.prepare(`SELECT COUNT(*) AS n FROM supporters WHERE ${where}`).get(...params) as { n: number }).n;
  const reads = (source: string) => count("source = ? AND mode = ? AND (state = 'active' OR (state = 'cancelled' AND paid_until > ?))", source, mode, now());
  return {
    found: found(),
    brought: broughtAt() != null,
    stripe: reads("stripe"),
    apple: reads("apple"),
    gift: reads("gift"),
    withFee: count(WITH_FEE, mode),
    fee: (getSetting(FEE) as Move["fee"]) || "",
    telling: getSetting(TELL) === "1",
    untold: count(UNTOLD, mode, now()),
    keyProblem: getSetting(PROBLEM) === "key",
  };
}

/** Take it all back here. Stripe keeps charging, exactly as before she came. */
export function forgetMove(): void {
  db.prepare("DELETE FROM supporters WHERE source <> 'mollie'").run();
  for (const name of MOVE_SETTINGS) setSetting(name, "");
}

/** Whether another key belongs to the Stripe account her readers pay to. */
export async function keyKnowsMoved(key: string): Promise<boolean> {
  const row = db.prepare("SELECT customer_id FROM supporters WHERE source = 'stripe' AND mode = ? AND state <> 'ended' LIMIT 1").get(stripe.stripeModeOf(key)) as { customer_id: string } | undefined;
  if (!row) return db.prepare("SELECT 1 FROM supporters WHERE source <> 'mollie' LIMIT 1").get() == null;
  try {
    await stripe.getSubscription(row.customer_id, key);
    return true;
  } catch (error) {
    if (error instanceof stripe.StripeError && error.status === 404) return false;
    throw error;
  }
}

export async function cardPageFor(s: Supporter, backTo: string): Promise<string | null> {
  if (s.source !== "stripe" || s.state !== "active" || s.mode !== stripe.stripeMode()) return null;
  try {
    const page = await stripe.cardPage(s.customer_id, backTo, getSetting(PORTAL) || null);
    setSetting(PORTAL, page.settings);
    return page.url;
  } catch (error) {
    console.error("[support] no card page:", error);
    return null;
  }
}

/* ---- by the clock ---- */

const HOUR = 60 * 60_000;
const clock = ((globalThis as { __publikMovedClock?: { next: number } }).__publikMovedClock ??= { next: 0 });

/** Every minute. Emails wait while her page is paused; payments don't. */
export async function checkMoved(paused: boolean, at = Date.now()): Promise<void> {
  if (!broughtAt() || !stripe.stripeMode()) return;
  if (at >= clock.next) {
    clock.next = at + HOUR;
    try {
      await syncMoved();
      if (getSetting(PROBLEM)) setSetting(PROBLEM, "");
    } catch (error) {
      console.error("[support] couldn't look at Stripe:", error);
      if (error instanceof stripe.StripeError && (error.status === 401 || error.status === 403)) setSetting(PROBLEM, "key");
    }
  }
  await goOnRemovingFee();
  if (!paused) await tellSome();
}
