/** The emails a supporter gets. Each one names the seller and links to the page where they can cancel. */
import { hasSupporterEssays } from "@/lib/articles";
import { noteLetter, type Letter } from "@/lib/email/letter";
import { siteHost, siteOrigin } from "@/lib/email/config";
import { getProfile } from "@/lib/profile";
import { euros, supportSettings } from "@/lib/support/config";
import type { Supporter } from "@/lib/support/supporters";

export const manageUrl = (s: Pick<Supporter, "token">) => `${siteOrigin()}/support/${s.token}`;
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const price = (s: Pick<Supporter, "amount_cents" | "period">) => `${euros(s.amount_cents)} a ${s.period}`;

const seller = () => `Seller: ${supportSettings().seller}`;
const test = (s: Supporter) => (s.mode === "test" ? "[Test] " : "");

export function thanksLetter(s: Supporter, paymentId: string, paidAt: string): Letter {
  const name = getProfile().name;
  return noteLetter({
    subject: `${test(s)}Thank you for supporting ${name}`,
    kicker: "Receipt",
    title: "Thank you.",
    paragraphs: [
      `You now support ${name} with ${price(s)}. We received your first payment of ${euros(s.amount_cents)} on ${day(paidAt)}.`,
      `The next payment is on ${day(s.paid_until!)}, and then every ${s.period} until you cancel. You can cancel any time, and get your money back if you change your mind within 14 days.`,
      ...(hasSupporterEssays() ? [`Every essay on ${siteHost()} is open to you. If one asks who you are, sign in with this email address.`] : []),
    ],
    button: { label: "See or cancel your support", url: manageUrl(s) },
    small: `Keep this email: the button is your private way in.\n${seller()}\nPayment ${paymentId}`,
  });
}

export function receiptLetter(s: Supporter, cents: number, paymentId: string, paidAt: string): Letter {
  const name = getProfile().name;
  return noteLetter({
    subject: `${test(s)}Receipt: ${euros(cents)} to ${name}`,
    kicker: "Receipt",
    title: "Thank you, again.",
    paragraphs: [
      `We received ${euros(cents)} on ${day(paidAt)} for your support of ${name}.`,
      s.state === "active" ? `The next payment is on ${day(s.paid_until!)}.` : "You have cancelled, so this was the last payment.",
    ],
    button: { label: s.state === "active" ? "See or cancel your support" : "See your support", url: manageUrl(s) },
    small: `${seller()}\nPayment ${paymentId}`,
  });
}

export function failedLetter(s: Supporter): Letter {
  const name = getProfile().name;
  return noteLetter({
    subject: `${test(s)}Your payment to ${name} didn’t go through`,
    kicker: "Support",
    title: "A payment didn’t go through.",
    paragraphs: [
      `We couldn’t take ${euros(s.amount_cents)} for your support of ${name}. Mollie, the payment company, may try again over the next days.`,
      "If your card or account has changed, cancel here and start again with the new one.",
    ],
    button: { label: "See or cancel your support", url: manageUrl(s) },
    small: seller(),
  });
}

export function endedLetter(s: Supporter, why: "cancelled" | "stopped" | "unpaid" | "refunded" | "refund-later"): Letter {
  const name = getProfile().name;
  const back = euros(s.amount_cents);
  const lines = {
    cancelled: [`Your support of ${name} is cancelled, and nothing more will be charged. Thank you for the time you were here.`],
    stopped: [`${name} has stopped taking support, so nothing more will be charged. Thank you for the time you were here.`],
    unpaid: [`The payments for your support of ${name} didn’t go through, so it has ended. Nothing more will be charged.`],
    refunded: [
      `You changed your mind within 14 days, so your support of ${name} is cancelled and ${back} is on its way back to you. It can take a few working days to arrive.`,
    ],
    "refund-later": [
      `You changed your mind within 14 days, so your support of ${name} is cancelled. ${name} will pay back ${back} within 14 days.`,
    ],
  }[why];
  return noteLetter({
    subject: `${test(s)}Your support of ${name} has ended`,
    kicker: "Support",
    title: why === "refunded" || why === "refund-later" ? "Cancelled and paid back." : "Your support has ended.",
    paragraphs: lines,
    button: { label: "See your support", url: manageUrl(s) },
    small: seller(),
  });
}
