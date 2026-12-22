/** The Mollie calls paid support needs, with plain fetch. https://docs.mollie.com/reference */
import { mollieApi, mollieKey, webhookUrl, type Period } from "@/lib/support/config";

type Amount = { value: string; currency: string };
export type MolliePayment = {
  id: string;
  /** open, pending, authorized, paid, canceled, expired, failed */
  status: string;
  amount: Amount;
  amountRefunded?: Amount;
  amountChargedBack?: Amount;
  customerId?: string;
  subscriptionId?: string;
  createdAt: string;
  paidAt?: string;
  _links: { checkout?: { href: string } };
};
export type MollieSubscription = { id: string; status: "pending" | "active" | "canceled" | "suspended" | "completed" };

export class MollieError extends Error {
  constructor(
    /** 0 when Mollie couldn't be reached */
    readonly status: number,
    detail: string,
  ) {
    super(`Mollie ${status}: ${detail}`);
  }
}

async function call<T>(method: string, path: string, opts: { body?: unknown; once?: string; key?: string } = {}): Promise<T> {
  const key = opts.key ?? mollieKey();
  if (!key) throw new MollieError(401, "no key");
  let res: Response;
  try {
    res = await fetch(mollieApi() + path, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        ...(opts.body !== undefined && { "Content-Type": "application/json" }),
        // the same key never does the same thing twice
        ...(opts.once && { "Idempotency-Key": opts.once }),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new MollieError(0, String(error instanceof Error ? error.message : error));
  }
  if (res.status === 204) return null as T;
  const data = (await res.json().catch(() => ({}))) as { detail?: string };
  if (!res.ok) throw new MollieError(res.status, data.detail ?? "");
  return data as T;
}

const enc = encodeURIComponent;
const eur = (cents: number): Amount => ({ currency: "EUR", value: (cents / 100).toFixed(2) });
export const centsOf = (amount?: Amount) => (amount ? Math.round(Number(amount.value) * 100) : 0);

export const profileFor = (key: string) => call<{ name: string; status: string }>("GET", "/profiles/me", { key });

/** Ways to pay that can start a repeating payment. */
export async function repeatingMethods(key: string): Promise<number> {
  const list = await call<{ count: number }>("GET", "/methods?sequenceType=first", { key });
  return list.count;
}

export const createCustomer = (email: string) => call<{ id: string }>("POST", "/customers", { body: { name: email, email } });

/** The first payment also gives permission for the ones after it. */
export const createFirstPayment = (o: { customerId: string; cents: number; description: string; redirectUrl: string }) =>
  call<MolliePayment>("POST", "/payments", {
    body: { amount: eur(o.cents), description: o.description, redirectUrl: o.redirectUrl, webhookUrl: webhookUrl(), customerId: o.customerId, sequenceType: "first" },
  });

export const getPayment = (id: string) => call<MolliePayment>("GET", `/payments/${enc(id)}`);

export const customerPayments = async (customerId: string) =>
  (await call<{ _embedded: { payments: MolliePayment[] } }>("GET", `/customers/${enc(customerId)}/payments?limit=20`))._embedded.payments;

export const createSubscription = (o: { customerId: string; cents: number; period: Period; startDate: string; description: string; once: string }) =>
  call<MollieSubscription>("POST", `/customers/${enc(o.customerId)}/subscriptions`, {
    once: o.once,
    body: { amount: eur(o.cents), interval: o.period === "year" ? "12 months" : "1 month", startDate: o.startDate, description: o.description, webhookUrl: webhookUrl() },
  });

/** The repeating payment this customer already has, if one is running. */
export const runningSubscription = async (customerId: string) =>
  (await call<{ _embedded: { subscriptions: MollieSubscription[] } }>("GET", `/customers/${enc(customerId)}/subscriptions`))._embedded.subscriptions.find(
    (s) => s.status === "active" || s.status === "pending",
  );

const subscription = (customerId: string, id: string) => `/customers/${enc(customerId)}/subscriptions/${enc(id)}`;

export const getSubscription = (customerId: string, id: string, key?: string) => call<MollieSubscription>("GET", subscription(customerId, id), { key });

export const moveSubscription = (customerId: string, id: string) =>
  call<MollieSubscription>("PATCH", subscription(customerId, id), { body: { webhookUrl: webhookUrl() } });

/** Stop charging. Fine when it had already stopped. */
export async function stopSubscription(customerId: string, id: string): Promise<void> {
  try {
    await call("DELETE", subscription(customerId, id));
  } catch (error) {
    if (!(error instanceof MollieError) || error.status === 0 || error.status === 401 || error.status >= 500) throw error;
    const now = await getSubscription(customerId, id);
    if (now.status !== "canceled" && now.status !== "completed") throw error;
  }
}

export const refund = (paymentId: string, cents: number, description: string) =>
  call<{ id: string }>("POST", `/payments/${enc(paymentId)}/refunds`, { once: `refund-${paymentId}`, body: { amount: eur(cents), description } });
