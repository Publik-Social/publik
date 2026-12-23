/**
 * Whether and how this Publik sends email. The key, the sender address and
 * the webhook secret come from the server's environment, or from Settings
 * (Features, Essays by email) for someone who runs their own Publik and
 * can't or won't change that. The environment wins. "Download everything"
 * leaves the key and the secret out (lib/export.ts), and they are never
 * sent back to the browser.
 */
import { config } from "@/lib/config";
import { planLimits } from "@/lib/plan";
import { getSetting, setSetting } from "@/lib/settings";

const env = (name: string) => process.env[name]?.trim() || null;

/** What she typed in Settings. */
export const EMAIL_KEY = "lettermint_token";
export const EMAIL_SECRET = "lettermint_webhook_secret";
const EMAIL_FROM = "email_from";

/** The server decides how email is sent, so Settings doesn't ask. */
export const emailOnServer = () => Boolean(env("LETTERMINT_TOKEN") || hostedBy());

const typed = (key: string) => (emailOnServer() ? null : getSetting(key) || null);

export function saveEmailKey(token: string, from: string): void {
  setSetting(EMAIL_KEY, token);
  setSetting(EMAIL_FROM, from);
}

export const saveWebhookSecret = (secret: string) => setSetting(EMAIL_SECRET, secret);

export function forgetEmailKey(): void {
  for (const key of [EMAIL_KEY, EMAIL_SECRET, EMAIL_FROM]) setSetting(key, "");
}

export const emailEnv = {
  /** Lettermint project token */
  get token() {
    return env("LETTERMINT_TOKEN") ?? typed(EMAIL_KEY);
  },
  /** the address essays come from, on a domain verified at Lettermint */
  get from() {
    return env("EMAIL_FROM") ?? typed(EMAIL_FROM);
  },
  /** Lettermint route for essays: newsletters go out on a broadcast route */
  get route() {
    return env("EMAIL_ROUTE") ?? "broadcast";
  },
  /** signing secret for bounce and complaint reports */
  get webhookSecret() {
    return env("LETTERMINT_WEBHOOK_SECRET") ?? typed(EMAIL_SECRET);
  },
  /** emails a month; the plan decides on a hosted copy; null = Publik sets no limit */
  get monthlyLimit(): number | null {
    const n = planLimits()?.emails ?? Number(env("EMAIL_MONTHLY_LIMIT") ?? NaN);
    return Number.isInteger(n) && n > 0 ? n : null;
  },
  /** where "Add more" goes, when whoever runs this Publik sells more */
  get moreUrl() {
    const url = env("EMAIL_MORE_URL");
    return url && /^https:\/\//.test(url) ? url : null;
  },
  get api() {
    return env("LETTERMINT_API") ?? "https://api.lettermint.co/v1";
  },
};

/** Who runs this Publik for her ("publik.social"), or null when she runs it herself. */
export function hostedBy(): string | null {
  return env("PUBLIK_HOSTED_BY");
}

/** There is a key and a sender address. */
export function emailConnected(): boolean {
  return Boolean(emailEnv.token && emailEnv.from);
}

/** Connected, and she has turned it on in Settings. */
export function emailOn(): boolean {
  return emailConnected() && getSetting("email_essays") === "1";
}

export function setEmailOn(on: boolean): void {
  setSetting("email_essays", on ? "1" : "0");
}

/** Where replies go, or null: replies are off. */
export function replyTo(): string | null {
  return getSetting("email_reply_to") || null;
}

export function setReplyTo(address: string | null): void {
  setSetting("email_reply_to", address ?? "");
}

export const siteOrigin = () => config.origin.replace(/\/$/, "");
export const siteHost = () => siteOrigin().replace(/^https?:\/\//, "");
