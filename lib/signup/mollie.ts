/** The few Mollie API calls hosted billing needs, with plain fetch. https://docs.mollie.com/reference */
import { site } from "@/lib/site";

export type MolliePayment = {
  id: string;
  status: string;
  sequenceType?: string;
  customerId?: string;
  subscriptionId?: string;
  amount: { value: string; currency: string };
  metadata?: { signupId?: number } | null;
  _links: { checkout?: { href: string } };
};

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!site.mollieKey) throw new Error("MOLLIE_API_KEY is not set");
  const res = await fetch(site.mollieBase + path, {
    method,
    headers: { Authorization: `Bearer ${site.mollieKey}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (res.status === 204) return null as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mollie ${method} ${path}: ${res.status} ${data.detail ?? ""}`);
  return data as T;
}

const amount = () => ({ currency: "EUR", value: site.price });
const enc = encodeURIComponent;

export const createCustomer = (name: string, email: string) => call<{ id: string }>("POST", "/customers", { name, email });

/** The first payment creates a mandate, so later months can be charged. */
export const createFirstPayment = (o: { customerId: string; description: string; redirectUrl: string; webhookUrl: string; signupId: number }) =>
  call<MolliePayment>("POST", "/payments", {
    amount: amount(), description: o.description, redirectUrl: o.redirectUrl, webhookUrl: o.webhookUrl,
    customerId: o.customerId, sequenceType: "first", metadata: { signupId: o.signupId },
  });

export const getPayment = (id: string) => call<MolliePayment>("GET", `/payments/${enc(id)}`);

export const createSubscription = (o: { customerId: string; startDate: string; description: string; webhookUrl: string; signupId: number }) =>
  call<{ id: string }>("POST", `/customers/${enc(o.customerId)}/subscriptions`, {
    amount: amount(), interval: "1 month", startDate: o.startDate, description: o.description,
    webhookUrl: o.webhookUrl, metadata: { signupId: o.signupId },
  });

export const cancelSubscription = (customerId: string, subscriptionId: string) =>
  call<null>("DELETE", `/customers/${enc(customerId)}/subscriptions/${enc(subscriptionId)}`);
