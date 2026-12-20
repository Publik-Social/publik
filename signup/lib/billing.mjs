import { config } from "./config.mjs";
import { byId, bySubscription, update, log, addMonth, handled, markHandled } from "./db.mjs";
import * as mollie from "./mollie.mjs";
import { send, mails } from "./mail.mjs";

const webhookUrl = () => `${config.baseUrl}/mollie/webhook`;
const describe = (s) => `Publik ${s.address}.${config.hostedDomain}`;

// Start a first payment and return the Mollie checkout URL.
export async function startPayment(s) {
  let customerId = s.mollie_customer_id;
  if (!customerId) {
    customerId = (await mollie.createCustomer(`${s.username}@${s.address}`, s.email)).id;
    update(s.id, { mollie_customer_id: customerId });
  }
  const p = await mollie.createFirstPayment({
    customerId, description: describe(s), signupId: s.id, webhookUrl: webhookUrl(),
    redirectUrl: `${config.baseUrl}/account/${s.token}?paid=1`,
  });
  log(s.id, "payment_started", p.id);
  return p._links.checkout.href;
}

// Mollie only tells us a payment id; we fetch the payment to see what happened.
// A payment is marked handled only after it went through, so if anything
// fails we answer 500 and Mollie tries again later.
export async function handleWebhook(paymentId) {
  const p = await mollie.getPayment(paymentId);
  if (handled(p.id, p.status)) return "already handled";
  const result = await apply(p);
  markHandled(p.id, p.status);
  return result;
}

async function apply(p) {
  if (p.subscriptionId) {
    const s = bySubscription(p.subscriptionId);
    if (!s) return "unknown subscription";
    if (p.status === "paid") {
      const paid_until = addMonth(s.paid_until && new Date(s.paid_until) > new Date() ? s.paid_until : new Date().toISOString());
      update(s.id, { paid_until, status: s.status === "cancelled" ? "cancelled" : "active" });
      log(s.id, "renewed", p.id);
      await send(...mails.renewed(s, s.token, p.amount.value));
    } else if (["failed", "expired", "canceled"].includes(p.status)) {
      log(s.id, "renew_failed", `${p.id} ${p.status}`);
      await send(...mails.failed(s, s.token));
      await send(...mails.adminFailed(s));
    }
    return "subscription payment";
  }

  const s = byId(Number(p.metadata?.signupId));
  if (!s) return "unknown signup";
  if (p.sequenceType !== "first" || p.status !== "paid") {
    log(s.id, "payment_" + p.status, p.id);
    return "first payment " + p.status;
  }
  if (s.mollie_subscription_id && s.status === "active") return "already active";

  // Paying during the trial keeps the free days: the paid month starts when the trial ends.
  const now = new Date();
  const from = s.status === "trial" && s.trial_ends_at && new Date(s.trial_ends_at) > now ? new Date(s.trial_ends_at) : now;
  const paid_until = addMonth(from.toISOString());
  const sub = await mollie.createSubscription({
    customerId: s.mollie_customer_id ?? p.customerId, startDate: paid_until.slice(0, 10),
    description: describe(s), webhookUrl: webhookUrl(), signupId: s.id,
  });
  const wasPaused = s.status === "paused";
  update(s.id, { status: "active", paid_until, mollie_subscription_id: sub.id, paused_at: null });
  log(s.id, "paid", `${p.id} ${sub.id}`);
  const fresh = byId(s.id);
  await send(...mails.paid(fresh, s.token));
  await send(...mails.adminPaid(fresh, wasPaused));
  return "activated";
}

export async function cancel(s) {
  if (s.mollie_subscription_id) {
    await mollie.cancelSubscription(s.mollie_customer_id, s.mollie_subscription_id);
  }
  update(s.id, { status: "cancelled", mollie_subscription_id: null });
  log(s.id, "cancelled");
  const fresh = byId(s.id);
  await send(...mails.cancelled(fresh, s.token));
  await send(...mails.adminCancelled(fresh));
}
