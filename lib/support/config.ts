/**
 * Paid support: readers pay her every month or year through her own Mollie
 * account. Publik never holds the money and takes no share. She is the
 * seller, so her name and details are on the support page and every receipt.
 *
 * The Mollie key is typed into Settings, so someone who can't change their
 * server's environment can connect too. "Download everything" removes it
 * (lib/export.ts), and it's never sent back to the browser.
 */
import { hasCommunity } from "@/lib/community";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { isPaused } from "@/lib/paused";
import { getSetting, setSetting } from "@/lib/settings";

export const MOLLIE_KEY = "mollie_key";

export type Mode = "live" | "test";
export type Period = "month" | "year";

export const AMOUNT_MIN = 3;
export const AMOUNT_MAX = 500;
/** a year costs ten months */
export const YEAR_MONTHS = 10;
export const TEXT_MAX = 600;
export const SELLER_MAX = 400;
const DEFAULT_AMOUNTS = [3, 5, 10];

/** SUPPORT=off closes support to anyone new, for whoever hosts Publik for others. Readers who already pay can still cancel. */
export const supportOffered = () => process.env.SUPPORT !== "off";

export const mollieApi = () => (process.env.MOLLIE_API_BASE ?? "https://api.mollie.com/v2").replace(/\/$/, "");

export const mollieKey = (): string | null => getSetting(MOLLIE_KEY) || null;

export const looksLikeKey = (key: string) => /^(live|test)_[A-Za-z0-9]{20,100}$/.test(key);
export const modeOf = (key: string): Mode => (key.startsWith("live_") ? "live" : "test");

export function supportMode(): Mode | null {
  const key = mollieKey();
  return key ? modeOf(key) : null;
}

export type SupportSettings = {
  on: boolean;
  /** her own line about why, shown on the support page */
  text: string;
  /** euros a month, lowest first */
  amounts: number[];
  yearly: boolean;
  /** business name, address, registration: who the reader buys from */
  seller: string;
};

export function parseAmounts(raw: string): number[] | null {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  const amounts = [...new Set(parts.map(Number))].sort((a, b) => a - b);
  const ok = amounts.length >= 1 && amounts.length <= 4 && amounts.every((n) => Number.isInteger(n) && n >= AMOUNT_MIN && n <= AMOUNT_MAX);
  return ok ? amounts : null;
}

export function supportSettings(): SupportSettings {
  return {
    on: getSetting("support_on") === "1",
    text: getSetting("support_text") ?? "",
    amounts: parseAmounts(getSetting("support_amounts") ?? "") ?? DEFAULT_AMOUNTS,
    yearly: getSetting("support_yearly") !== "0",
    seller: getSetting("support_seller") ?? "",
  };
}

export function saveSupportSettings(s: SupportSettings): void {
  setSetting("support_on", s.on ? "1" : "0");
  setSetting("support_text", s.text);
  setSetting("support_amounts", s.amounts.join(","));
  setSetting("support_yearly", s.yearly ? "1" : "0");
  setSetting("support_seller", s.seller);
}

/** Turned on, and everything it needs is there. Receipts go by email. People who already pay don't depend on this. */
export function supportReady(): boolean {
  const s = supportSettings();
  return supportOffered() && hasCommunity() && s.on && s.seller !== "" && mollieKey() != null && emailConnected();
}

/** Open to visitors: real payments only. With a test key only she sees the page. */
export const supportOpen = () => supportReady() && supportMode() === "live" && !isPaused();

/** The Support button on her own page, before and after it's open to visitors. */
export function ownSupport(): { support: boolean; supportNote?: string } {
  if (!supportReady()) return { support: false };
  return {
    support: true,
    supportNote: supportOpen() ? "Visitors see this too." : supportMode() === "test" ? "Test mode. Only you see this." : "Only you see this while your page is paused.",
  };
}

export const priceCents = (monthly: number, period: Period) => monthly * 100 * (period === "year" ? YEAR_MONTHS : 1);

/** currencies without a smaller part, at Stripe */
const WHOLE = new Set("bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf".split(" "));

/** "4.50", for a spreadsheet */
export const plainAmount = (cents: number, currency: string) => (WHOLE.has(currency) ? String(cents) : (cents / 100).toFixed(2));

/** An amount in any currency: readers who came from Substack pay in hers. */
export function money(cents: number, currency = "eur"): string {
  if (currency === "eur") return euros(cents);
  const amount = WHOLE.has(currency) ? cents : cents / 100;
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, ...(Number.isInteger(amount) && { minimumFractionDigits: 0, maximumFractionDigits: 0 }) }).format(amount);
}

/** "€5", "€4.50" */
export const euros = (cents: number) => `€${cents % 100 === 0 ? (cents / 100).toLocaleString("en-GB") : (cents / 100).toFixed(2)}`;

/** Where Mollie reports payments. Mollie refuses addresses it can't reach, such as localhost. */
export function webhookUrl(): string | undefined {
  const origin = siteOrigin();
  return /^https:\/\//.test(origin) && !/^https:\/\/(localhost|127\.|\[)/.test(origin) ? `${origin}/api/support/webhook` : undefined;
}
