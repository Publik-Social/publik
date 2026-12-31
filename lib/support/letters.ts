/** The emails a supporter gets. Each one names the seller and links to the page where they can cancel. */
import { hasSupporterEssays } from "@/lib/articles";
import { noteLetter, type Letter } from "@/lib/email/letter";
import { siteHost, siteOrigin } from "@/lib/email/config";
import { getsEssays } from "@/lib/email/readers";
import { getProfile } from "@/lib/profile";
import { euros, money, supportOpen, supportSettings } from "@/lib/support/config";
import type { Supporter } from "@/lib/support/supporters";

export const manageUrl = (s: Pick<Supporter, "token">) => `${siteOrigin()}/support/${s.token}`;
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const price = (s: Pick<Supporter, "amount_cents" | "currency" | "period">) => (s.amount_cents ? `${money(s.amount_cents, s.currency)} a ${s.period}` : `a payment every ${s.period}`);

/** empty for someone who only has readers from Substack, and never filled it in */
const seller = () => (supportSettings().seller ? `Seller: ${supportSettings().seller}` : undefined);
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
      ...(getsEssays(s.email) ? ["New essays also come to this address, in full. Each one has a link to unsubscribe."] : []),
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

/**
 * To someone who paid for her Substack: she writes here now. Whoever pays by
 * card has nothing to do; whoever pays in the iPhone app has to stop that
 * themselves, because nobody else can.
 */
export function movedLetter(s: Supporter): Letter {
  const name = getProfile().name;
  const first = name.split(/\s+/)[0];
  const until = s.paid_until ? day(s.paid_until) : null;
  const note = { kicker: "From Substack", title: `${first} has moved.`, subject: `${test(s)}${name} has moved from Substack` };
  const sign = "The button takes you to your own page, where you open the essays in your browser. On another device, sign in with this email address.";
  if (s.source === "stripe" && s.state === "active") {
    return noteLetter({
      ...note,
      paragraphs: [
        `You pay for ${name}’s writing${s.amount_cents ? ` with ${price(s)}` : ` every ${s.period}`}. ${first} now publishes at ${siteHost()} instead of Substack.`,
        "Your payment carries on as before, so you don’t need to do anything, and you don’t need to pay again.",
        sign,
      ],
      button: { label: "Open your page", url: manageUrl(s) },
      small: `Keep this email: the button is your private way in. On your page you can also change your card or cancel${until ? `. The next payment is on ${until}` : ""}.`,
    });
  }
  const open = supportOpen();
  return noteLetter({
    ...note,
    paragraphs: [
      `You read ${name}’s essays on Substack. ${first} now publishes at ${siteHost()} instead. You can read every essay there until ${until}, at no extra cost.`,
      ...(s.source === "apple"
        ? [
            `If you pay in Substack’s iPhone app, that payment can’t move, and only you can stop it. On your iPhone, open Settings, tap your name, then Subscriptions, and cancel Substack there.`,
            ...(open ? [`If you’d like to go on after that, you can support ${first} at ${siteOrigin()}/support.`] : []),
          ]
        : open
          ? [`If you’d like to go on after that, you can support ${first} at ${siteOrigin()}/support.`]
          : []),
      sign,
    ],
    button: { label: "Open your page", url: manageUrl(s) },
    small: "Keep this email: the button is your private way in.",
  });
}

export function endedLetter(s: Supporter, why: "cancelled" | "stopped" | "unpaid" | "refunded" | "refund-later"): Letter {
  const name = getProfile().name;
  const back = euros(s.amount_cents);
  const rest = s.source === "stripe" && s.paid_until && hasSupporterEssays() ? [`You can read every essay until ${day(s.paid_until)}.`] : [];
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
    credit: "none",
    title: why === "refunded" || why === "refund-later" ? "Cancelled and paid back." : "Your support has ended.",
    paragraphs: [...lines, ...rest, ...(getsEssays(s.email) ? ["New essays still come to you by email. Each one has a link to unsubscribe."] : [])],
    button: { label: "See your support", url: manageUrl(s) },
    small: seller(),
  });
}
