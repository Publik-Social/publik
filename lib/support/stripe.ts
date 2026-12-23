/**
 * The Stripe calls for readers who paid on Substack, with plain fetch.
 * Their payments are in the writer's own Stripe account and go on after she
 * leaves Substack, so Publik only looks after what is already there: it
 * reads who pays, stops a payment when a reader cancels, and removes the
 * share Substack takes. New supporters always pay through Mollie.
 * https://docs.stripe.com/api/subscriptions
 */
import { getSetting } from "@/lib/settings";
import type { Mode, Period } from "@/lib/support/config";

export const STRIPE_KEY = "stripe_key";
/** answers keep this shape whatever version the account is on */
const VERSION = "2025-03-31.basil";

const api = () => (process.env.STRIPE_API_BASE ?? "https://api.stripe.com/v1").replace(/\/$/, "");
const savedKey = () => getSetting(STRIPE_KEY) || null;

/** A key that can do only what it was made for. A full test key moves no real money, so that one is fine too. */
export const looksLikeStripeKey = (key: string) => /^(rk_live|rk_test|sk_test)_[A-Za-z0-9_]{10,300}$/.test(key);
export const isFullKey = (key: string) => /^sk_(live|org)_/.test(key);
export const stripeModeOf = (key: string): Mode => (/^.k_live_/.test(key) ? "live" : "test");
export function stripeMode(): Mode | null {
  const key = savedKey();
  return key ? stripeModeOf(key) : null;
}

export class StripeError extends Error {
  constructor(
    /** 0 when Stripe couldn't be reached */
    readonly status: number,
    detail: string,
  ) {
    super(`Stripe ${status}: ${detail}`);
  }
}

type Item = { quantity?: number; current_period_end?: number; price: { unit_amount: number | null; recurring: { interval: "day" | "week" | "month" | "year"; interval_count: number } | null } };
type Customer = { id: string; email?: string | null; deleted?: boolean };
export type StripeSubscription = {
  id: string;
  status: "incomplete" | "incomplete_expired" | "trialing" | "active" | "past_due" | "canceled" | "unpaid" | "paused";
  /** the service that made it */
  application: string | { id: string } | null;
  application_fee_percent: number | null;
  cancel_at_period_end: boolean;
  cancel_at: number | null;
  canceled_at: number | null;
  ended_at: number | null;
  start_date: number;
  currency: string;
  customer: string | Customer;
  discounts?: unknown[] | null;
  items: { data: Item[] };
};

async function call<T>(method: "GET" | "POST", path: string, params: Record<string, string> = {}, key = savedKey()): Promise<T> {
  if (!key) throw new StripeError(401, "no key");
  const query = new URLSearchParams(params).toString();
  let res: Response;
  try {
    res = await fetch(`${api()}${path}${method === "GET" && query ? `?${query}` : ""}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Stripe-Version": VERSION, ...(method === "POST" && { "Content-Type": "application/x-www-form-urlencoded" }) },
      body: method === "POST" ? query : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new StripeError(0, String(error instanceof Error ? error.message : error));
  }
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if (!res.ok) throw new StripeError(res.status, data.error?.message ?? "");
  return data as T;
}

const enc = encodeURIComponent;
const WITH_CUSTOMER = { "expand[]": "customer" };

/**
 * Whether the key may do everything we need. For the two permissions to
 * change things we ask about payments that don't exist: Stripe answers 403
 * when the key may not, and otherwise that there is no such thing.
 */
export async function missingPermission(key: string): Promise<"customers" | "subscriptions" | "portal" | null> {
  const may = async (method: "GET" | "POST", path: string, params: Record<string, string>) => {
    try {
      await call(method, path, params, key);
    } catch (error) {
      if (!(error instanceof StripeError)) throw error;
      if (error.status === 403) return false;
      if (error.status === 0 || error.status === 401 || error.status === 429 || error.status >= 500) throw error;
    }
    return true;
  };
  if (!(await may("GET", "/customers", { limit: "1" }))) return "customers";
  if (!(await may("GET", "/subscriptions", { limit: "1" })) || !(await may("POST", "/subscriptions/sub_publik_none", { "metadata[publik]": "1" }))) return "subscriptions";
  return (await may("POST", "/billing_portal/sessions", { customer: "cus_publik_none" })) ? null : "portal";
}

/** Every payment that hasn't ended, a hundred at a time. */
export async function* runningSubscriptions(key?: string): AsyncGenerator<StripeSubscription> {
  let after: string | undefined;
  for (;;) {
    const page = await call<{ data: StripeSubscription[]; has_more: boolean }>("GET", "/subscriptions", { limit: "100", ...WITH_CUSTOMER, ...(after && { starting_after: after }) }, key);
    yield* page.data;
    after = page.data.at(-1)?.id;
    if (!page.has_more || !after) return;
  }
}

export const getSubscription = (id: string, key?: string) => call<StripeSubscription>("GET", `/subscriptions/${enc(id)}`, WITH_CUSTOMER, key);

/** Charge nothing more; what they paid for runs to its end. */
export async function cancelAtPeriodEnd(id: string): Promise<StripeSubscription> {
  try {
    return await call<StripeSubscription>("POST", `/subscriptions/${enc(id)}`, { cancel_at_period_end: "true", ...WITH_CUSTOMER });
  } catch (error) {
    if (!(error instanceof StripeError) || error.status === 0 || error.status === 401 || error.status === 403 || error.status >= 500) throw error;
    const now = await getSubscription(id);
    if (now.status !== "canceled" && now.status !== "incomplete_expired") throw error;
    return now;
  }
}

/** Remove the share another service takes. Stripe allows it once that service is disconnected from the account. */
export const removeFee = (id: string) => call<StripeSubscription>("POST", `/subscriptions/${enc(id)}`, { application_fee_percent: "", ...WITH_CUSTOMER });

/** A page at Stripe where the reader changes the card they pay with. `settings` is what that page may do, made once. */
export async function cardPage(id: string, backTo: string, settings: string | null): Promise<{ url: string; settings: string }> {
  const { customer } = await getSubscription(id);
  const made =
    settings ??
    (
      await call<{ id: string }>("POST", "/billing_portal/configurations", {
        "features[payment_method_update][enabled]": "true",
        "features[invoice_history][enabled]": "true",
      })
    ).id;
  const session = await call<{ url: string }>("POST", "/billing_portal/sessions", {
    customer: typeof customer === "string" ? customer : customer.id,
    configuration: made,
    return_url: backTo,
    "flow_data[type]": "payment_method_update",
  });
  return { url: session.url, settings: made };
}

/* ---- reading a payment ---- */

export const appOf = (s: StripeSubscription) => (s.application == null ? null : typeof s.application === "string" ? s.application : s.application.id);
export const emailOf = (s: StripeSubscription) => (typeof s.customer === "string" ? null : (s.customer.email ?? null));
export const periodOf = (s: StripeSubscription): Period => {
  const every = s.items.data[0]?.price.recurring;
  return every?.interval === "year" || (every?.interval === "month" && every.interval_count >= 12) ? "year" : "month";
};
/** What they pay each time; 0 when there is a discount, because the price alone would be wrong then. */
export const amountOf = (s: StripeSubscription) => (s.discounts?.length ? 0 : s.items.data.reduce((sum, i) => sum + (i.price.unit_amount ?? 0) * (i.quantity ?? 1), 0));
export const isoOf = (seconds: number) => new Date(seconds * 1000).toISOString();
/** When the time they have paid for ends. */
export function endOf(s: StripeSubscription): string | null {
  const end = s.ended_at ?? s.cancel_at ?? s.items.data[0]?.current_period_end;
  return end ? isoOf(end) : null;
}
