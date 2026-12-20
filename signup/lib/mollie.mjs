// The few Mollie API calls we need, with plain fetch.
// Docs: https://docs.mollie.com/reference
import { config } from "./config.mjs";

async function call(method, path, body) {
  if (!config.mollieKey) throw new Error("MOLLIE_API_KEY is not set");
  const res = await fetch(config.mollieBase + path, {
    method,
    headers: { Authorization: `Bearer ${config.mollieKey}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mollie ${method} ${path}: ${res.status} ${data.detail ?? ""}`);
  return data;
}

const amount = (value) => ({ currency: "EUR", value });

export const createCustomer = (name, email) => call("POST", "/customers", { name, email });

// The first payment creates a mandate, so later months can be charged.
export const createFirstPayment = ({ customerId, description, redirectUrl, webhookUrl, signupId }) =>
  call("POST", "/payments", {
    amount: amount(config.price), description, redirectUrl, webhookUrl,
    customerId, sequenceType: "first", metadata: { signupId },
  });

export const getPayment = (id) => call("GET", `/payments/${encodeURIComponent(id)}`);

export const createSubscription = ({ customerId, startDate, description, webhookUrl, signupId }) =>
  call("POST", `/customers/${encodeURIComponent(customerId)}/subscriptions`, {
    amount: amount(config.price), interval: "1 month", startDate, description, webhookUrl,
    metadata: { signupId },
  });

export const cancelSubscription = (customerId, subscriptionId) =>
  call("DELETE", `/customers/${encodeURIComponent(customerId)}/subscriptions/${encodeURIComponent(subscriptionId)}`);
