"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { setSetting } from "@/lib/settings";
import { isAuthed } from "@/lib/auth";
import { clientIp } from "@/lib/login-limit";
import {
  MOLLIE_KEY,
  SELLER_MAX,
  TEXT_MAX,
  looksLikeKey,
  modeOf,
  parseAmounts,
  saveSupportSettings,
  supportMode,
  supportOffered,
  supportOpen,
  supportSettings,
  type Period,
} from "@/lib/support/config";
import { MollieError, profileFor, repeatingMethods } from "@/lib/support/mollie";
import {
  cancelSupport,
  countAtMollie,
  keyKnowsSupporters,
  markRefunded,
  retryRefund,
  startSupport,
  supporterByToken,
  stopEveryone,
  withdrawSupport,
  type EndResult,
  type StartResult,
} from "@/lib/support/supporters";
import { essayForSupporters, mayAsk, readingAs, sendReadingLink, spendReadingLink, startReading, stopReading, supports } from "@/lib/support/reading";
import { cardPageFor } from "@/lib/support/moved";
import { siteOrigin } from "@/lib/email/config";
import { cleanEmail } from "@/lib/email/address";
import { leaveByEmail, signUpSupporter } from "@/lib/email/readers";
import { after } from "next/server";

const PAGE = "/manage/support";

/** The actions below the line are hers; each one checks that she is signed in. */
async function gate() {
  if (!(await isAuthed())) redirect("/login");
  if (!supportOffered()) redirect("/settings");
}

/* ---- for readers: no sign-in. startSupport limits tries; the token in the link is theirs alone ---- */

export async function startSupportAction(email: string, monthly: number, period: Period, trap: string, from: string | null = null, essays = false): Promise<StartResult> {
  // a field people never see; only bots fill it in
  if (trap) return { error: "failed" };
  // with a test key the page is only for her
  if (!supportOpen() && !(await isAuthed())) return { error: "off" };
  return startSupport(String(email).slice(0, 300), Number(monthly), period, clientIp(await headers()), essayForSupporters(from)?.slug ?? null, essays === true);
}

/** "Already a supporter?" under an essay. The answer is the same for every address. */
export async function askReadingLinkAction(email: string, slug: string, trap: string): Promise<"ok" | "address" | "wait"> {
  if (trap) return "ok";
  const address = cleanEmail(String(email).slice(0, 300));
  if (!address) return "address";
  const ip = clientIp(await headers());
  if (!mayAsk(ip)) return "wait";
  // sending takes longer than not sending: do either once they have their answer
  after(() => sendReadingLink(address, String(slug), ip).catch((error) => console.error("[support] reading link:", error)));
  return "ok";
}

/** The link from that email. Returns where to go, or null when it no longer works. */
export async function openByLinkAction(token: string): Promise<string | null> {
  const link = spendReadingLink(String(token));
  if (!link) return null;
  await startReading(link.email);
  return link.slug ? `/a/${link.slug}#rest` : "/?kind=article";
}

/** From their own support page, which only they have the address of. */
export async function openByReceiptAction(token: string, slug: string | null): Promise<string | null> {
  const s = supporterByToken(String(token));
  if (!s || (s.state !== "active" && s.state !== "cancelled") || !supports(s.email)) return null;
  await startReading(s.email);
  const essay = essayForSupporters(slug);
  return essay ? `/a/${essay.slug}?thanks=1#rest` : "/?kind=article";
}

export async function readHereAction(formData: FormData) {
  const to = await openByReceiptAction(String(formData.get("token") ?? ""), null);
  if (to) redirect(to);
}

/** To Stripe, where someone who came from Substack changes the card they pay with. */
export async function changeCardAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const s = supporterByToken(token);
  if (!s) redirect("/");
  const back = `${siteOrigin()}/support/${s.token}`;
  redirect((await cardPageFor(s, back)) ?? `/support/${s.token}?card=failed`);
}

/** Whole essays by email, on or off, from their own support page. */
export async function essaysByEmailAction(formData: FormData) {
  const s = supporterByToken(String(formData.get("token") ?? ""));
  if (!s || !supports(s.email)) redirect("/");
  if (formData.get("on") === "1") signUpSupporter(s.email, true);
  else leaveByEmail(s.email);
  revalidatePath(`/support/${s.token}`);
}

/** The same from under an essay, for the address this browser is signed in with. */
export async function emailMeEssaysAction(formData: FormData) {
  const email = await readingAs();
  if (email) signUpSupporter(email, true);
  revalidatePath(`/a/${encodeURIComponent(String(formData.get("slug") ?? ""))}`);
}

export async function stopReadingAction(formData: FormData) {
  await stopReading();
  redirect(`/a/${encodeURIComponent(String(formData.get("slug") ?? ""))}`);
}

export async function endSupportAction(token: string, how: "cancel" | "withdraw"): Promise<EndResult> {
  const result = how === "withdraw" ? await withdrawSupport(String(token)) : await cancelSupport(String(token));
  if (result === "ok") {
    revalidatePath(`/support/${token}`);
    revalidatePath(PAGE);
  }
  return result;
}

/* ---- hers ---- */

export async function connectMollieAction(formData: FormData) {
  await gate();
  const key = String(formData.get("key") ?? "").trim();
  if (!looksLikeKey(key)) redirect(`${PAGE}?error=key#mollie`);
  const mode = modeOf(key);
  let problem: string | null = null;
  try {
    const profile = await profileFor(key);
    if (mode === "live" && profile.status !== "verified") problem = "unverified";
    // the live supporters would be out of reach
    else if (mode === "test" && supportMode() === "live" && countAtMollie("live") > 0) problem = "active";
    else if ((await repeatingMethods(key)) === 0) problem = "methods";
    else if (!(await keyKnowsSupporters(key, mode))) problem = "other-account";
    else {
      setSetting(MOLLIE_KEY, key);
      setSetting("mollie_name", profile.name);
    }
  } catch (error) {
    problem = error instanceof MollieError && (error.status === 401 || error.status === 403) ? "key" : "unreachable";
  }
  revalidatePath("/");
  redirect(problem ? `${PAGE}?error=${problem}#mollie` : `${PAGE}?saved=mollie#mollie`);
}

export async function disconnectMollieAction() {
  await gate();
  const mode = supportMode();
  // without the key nobody could cancel here, and Mollie would go on charging them
  if (mode === "live" && countAtMollie(mode) > 0) redirect(`${PAGE}?error=active#mollie`);
  setSetting(MOLLIE_KEY, "");
  revalidatePath("/");
  redirect(PAGE);
}

export async function saveSupportAction(formData: FormData) {
  await gate();
  const field = (name: string, max: number) => String(formData.get(name) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
  const amounts = parseAmounts(String(formData.get("amounts") ?? ""));
  const seller = field("seller", SELLER_MAX);
  const before = supportSettings();
  // the switch is in Settings > Features; "Save and turn on" is the last step of setting it up
  const on = before.on || formData.get("open") === "1";
  // what she typed is kept either way; it just doesn't open until it's complete.
  // Amounts we can't read leave the old ones, so they don't close support that is open.
  saveSupportSettings({
    on: on && seller !== "" && (amounts != null || before.on),
    text: field("text", TEXT_MAX),
    amounts: amounts ?? before.amounts,
    yearly: formData.get("yearly") === "1",
    seller,
  });
  revalidatePath("/");
  redirect(`${PAGE}?${!amounts ? "error=amounts" : on && !seller ? "error=seller" : "saved=page"}#page`);
}

export async function stopEveryoneAction() {
  await gate();
  saveSupportSettings({ ...supportSettings(), on: false });
  const left = await stopEveryone();
  revalidatePath("/");
  redirect(`${PAGE}?${left > 0 ? "error=stop" : "saved=stopped"}#supporters`);
}

export async function refundAction(formData: FormData) {
  await gate();
  const id = String(formData.get("id") ?? "");
  const ok = formData.get("do") === "done" ? (markRefunded(id), true) : await retryRefund(id);
  redirect(`${PAGE}?${ok ? "saved=refund" : "error=refund"}#supporters`);
}
