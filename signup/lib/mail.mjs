import { config } from "./config.mjs";

let transport;
async function getTransport() {
  if (!config.smtpUrl) return null;
  if (!transport) {
    const { default: nodemailer } = await import("nodemailer");
    transport = nodemailer.createTransport(config.smtpUrl);
  }
  return transport;
}

// Sent emails are also kept here, so tests can read them.
export const outbox = [];

export async function send(to, subject, text) {
  if (!to) return;
  outbox.push({ to, subject, text });
  const t = await getTransport();
  if (!t) {
    console.log(`\n--- email to ${to}: ${subject}\n${text}\n---`);
    return;
  }
  await t.sendMail({ from: config.mailFrom, to, subject, text });
}

const sign = "\n\nPublik\nhttps://publik.social";
const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });

export const handle = (s) => `@${s.username}@${s.address}.${config.hostedDomain}`;
export const site = (s) => `https://${s.address}.${config.hostedDomain}`;
export const accountUrl = (token) => `${config.baseUrl}/account/${token}`;

export const mails = {
  welcome: (s, token) => [s.email, "We're setting up your Publik",
    `Thanks for starting a Publik. Your address will be ${handle(s)}.\n\n` +
    `We set up each Publik by hand for now, so it can take up to a day. ` +
    `You'll get another email with a link to finish setting it up. ` +
    `Your 14 free days start then, and no card is needed.\n\n` +
    `Your account page: ${accountUrl(token)}` + sign],
  adminNew: (s) => [config.adminEmail, `New Publik signup: ${s.address}`,
    `${handle(s)}\n${s.email}\n\nSet it up, then run:\n  npm run admin -- ready ${s.address} <setup-code>`],
  ready: (s, token, code) => [s.email, "Your Publik is ready",
    `Your Publik is ready at ${site(s)}.\n\n` +
    `Finish setting it up here (choose a password and a name):\n` +
    `${site(s)}/setup?code=${encodeURIComponent(code)}\n\n` +
    `Your free trial runs until ${fmtDate(s.trial_ends_at)}. After that it's €${config.priceLabel} a month. ` +
    `You can add payment or cancel any time on your account page:\n${accountUrl(token)}` + sign],
  reminder: (s, token) => [s.email, "Your Publik trial ends in a few days",
    `Your free trial of ${handle(s)} ends on ${fmtDate(s.trial_ends_at)}.\n\n` +
    `To keep it, add payment here. It's €${config.priceLabel} a month and you can cancel any time:\n${accountUrl(token)}\n\n` +
    `If you don't, your Publik is paused: nobody can see it, but you can still sign in and download everything for ${config.pausedKeepDays} days.` + sign],
  paused: (s, token) => [s.email, "Your Publik is paused",
    `Your free trial of ${handle(s)} has ended, so your Publik is paused.\n\n` +
    `You can still download everything for ${config.pausedKeepDays} days. To start it again, add payment here:\n${accountUrl(token)}` + sign],
  adminPaused: (s) => [config.adminEmail, `Trial ended without payment: ${s.address}`,
    `${handle(s)} (${s.email}) didn't pay. Pause the site:\n  (server) pause ${s.address}`],
  paid: (s, token) => [s.email, "Thanks, your Publik is yours",
    `We received your payment of €${config.priceLabel}. Your Publik continues at ${site(s)}.\n\n` +
    `You'll be charged €${config.priceLabel} each month. Receipts and cancelling: ${accountUrl(token)}` + sign],
  adminPaid: (s, wasPaused) => [config.adminEmail, `Paid: ${s.address}${wasPaused ? " (was paused, unpause it)" : ""}`,
    `${handle(s)} (${s.email}) paid €${config.priceLabel}.`],
  renewed: (s, token, amount) => [s.email, `Receipt: Publik, €${amount}`,
    `We received €${amount} for ${handle(s)}. Thank you.\n\nAccount and cancelling: ${accountUrl(token)}` + sign],
  failed: (s, token) => [s.email, "We couldn't take this month's payment",
    `This month's payment for ${handle(s)} didn't go through. Please check your payment details here:\n${accountUrl(token)}` + sign],
  adminFailed: (s) => [config.adminEmail, `Payment failed: ${s.address}`, `${handle(s)} (${s.email})`],
  cancelled: (s, token) => [s.email, "Your Publik subscription is cancelled",
    `You won't be charged again. ${handle(s)} stays online until ${fmtDate(s.paid_until)}, and you can download everything until then and for ${config.pausedKeepDays} days after.\n\nChanged your mind? Start again here: ${accountUrl(token)}` + sign],
  adminCancelled: (s) => [config.adminEmail, `Cancelled: ${s.address}`,
    `${handle(s)} (${s.email}) cancelled. Paid until ${s.paid_until}.`],
};
