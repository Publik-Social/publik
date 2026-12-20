import { site } from "@/lib/site";
import type { Signup } from "@/lib/signup/store";


declare global {
  // sent emails, kept for the end-to-end test (SIGNUP_KEEP_OUTBOX=1)
  var __signupOutbox: { to: string; subject: string; text: string }[] | undefined;
}

type Transport = { sendMail(o: { from: string; to: string; subject: string; text: string }): Promise<unknown> };
let transport: Transport | undefined;

export type Mail = { to: string; subject: string; text: string };
const m = (to: string, subject: string, text: string): Mail => ({ to, subject, text });

export async function send({ to, subject, text }: Mail) {
  if (!to) return;
  if (process.env.SIGNUP_KEEP_OUTBOX === "1") (globalThis.__signupOutbox ??= []).push({ to, subject, text });
  if (!site.smtpUrl) {
    console.log(`\n--- email to ${to}: ${subject}\n${text}\n---`);
    return;
  }
  if (!transport) {
    const nodemailer = await import("nodemailer");
    transport = nodemailer.createTransport(site.smtpUrl) as Transport;
  }
  await transport.sendMail({ from: site.mailFrom, to, subject, text });
}

const sign = "\n\nPublik\nhttps://publik.social";
const fmtDate = (iso: string | null) =>
  !iso ? "" :
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });

export const handle = (s: Signup) => `@${s.username}@${s.address}.${site.hostedDomain}`;
export const siteUrl = (s: Signup) => `https://${s.address}.${site.hostedDomain}`;
export const accountUrl = (token: string) => `${site.baseUrl}/account/${token}`;

export const mails = {
  welcome: (s: Signup, token: string) => m(s.email, "We're setting up your Publik",
    `Thanks for starting a Publik. Your address will be ${handle(s)}.\n\n` +
    `We set up each Publik by hand for now, so it can take up to a day. ` +
    `You'll get another email with a link to finish setting it up. ` +
    `Your 14 free days start then, and no card is needed.\n\n` +
    `Your account page: ${accountUrl(token)}` + sign),
  adminNew: (s: Signup) => m(site.adminEmail, `New Publik signup: ${s.address}`,
    `${handle(s)}\n${s.email}\n\nSet it up, then mark it ready on ${site.baseUrl}/settings/signups with its setup code.`),
  ready: (s: Signup, token: string, code: string) => m(s.email, "Your Publik is ready",
    `Your Publik is ready at ${siteUrl(s)}.\n\n` +
    `Finish setting it up here (choose a password and a name):\n` +
    `${siteUrl(s)}/setup?code=${encodeURIComponent(code)}\n\n` +
    `Your free trial runs until ${fmtDate(s.trial_ends_at)}. After that it's €${site.priceLabel} a month. ` +
    `You can add payment or cancel any time on your account page:\n${accountUrl(token)}` + sign),
  reminder: (s: Signup, token: string) => m(s.email, "Your Publik trial ends in a few days",
    `Your free trial of ${handle(s)} ends on ${fmtDate(s.trial_ends_at)}.\n\n` +
    `To keep it, add payment here. It's €${site.priceLabel} a month and you can cancel any time:\n${accountUrl(token)}\n\n` +
    `If you don't, your Publik is paused: nobody can see it, but you can still sign in and download everything for ${site.pausedKeepDays} days.` + sign),
  paused: (s: Signup, token: string) => m(s.email, "Your Publik is paused",
    `Your free trial of ${handle(s)} has ended, so your Publik is paused.\n\n` +
    `You can still download everything for ${site.pausedKeepDays} days. To start it again, add payment here:\n${accountUrl(token)}` + sign),
  adminPaused: (s: Signup) => m(site.adminEmail, `Trial ended without payment: ${s.address}`,
    `${handle(s)} (${s.email}) didn't pay. Pause the site.`),
  paid: (s: Signup, token: string) => m(s.email, "Thanks, your Publik is yours",
    `We received your payment of €${site.priceLabel}. Your Publik continues at ${siteUrl(s)}.\n\n` +
    `You'll be charged €${site.priceLabel} each month. Receipts and cancelling: ${accountUrl(token)}` + sign),
  adminPaid: (s: Signup, wasPaused: boolean) => m(site.adminEmail, `Paid: ${s.address}${wasPaused ? " (was paused, unpause it)" : ""}`,
    `${handle(s)} (${s.email}) paid €${site.priceLabel}.`),
  renewed: (s: Signup, token: string, amount: string) => m(s.email, `Receipt: Publik, €${amount}`,
    `We received €${amount} for ${handle(s)}. Thank you.\n\nAccount and cancelling: ${accountUrl(token)}` + sign),
  failed: (s: Signup, token: string) => m(s.email, "We couldn't take this month's payment",
    `This month's payment for ${handle(s)} didn't go through. Please check your payment details here:\n${accountUrl(token)}` + sign),
  adminFailed: (s: Signup) => m(site.adminEmail, `Payment failed: ${s.address}`, `${handle(s)} (${s.email})`),
  cancelled: (s: Signup, token: string) => m(s.email, "Your Publik subscription is cancelled",
    `You won't be charged again. ${handle(s)} stays online until ${fmtDate(s.paid_until)}, and you can download everything until then and for ${site.pausedKeepDays} days after.\n\nChanged your mind? Start again here: ${accountUrl(token)}` + sign),
  adminCancelled: (s: Signup) => m(site.adminEmail, `Cancelled: ${s.address}`,
    `${handle(s)} (${s.email}) cancelled. Paid until ${s.paid_until}.`),
};
