/**
 * Whether and how this Publik sends email. The key is an environment
 * setting, not something typed into Settings, because "Download everything"
 * contains the whole database and a key must never travel with it.
 */
import { config } from "@/lib/config";
import { getSetting, setSetting } from "@/lib/settings";

const env = (name: string) => process.env[name]?.trim() || null;

export const emailEnv = {
  /** Lettermint project token */
  get token() {
    return env("LETTERMINT_TOKEN");
  },
  /** the address essays come from, on a domain verified at Lettermint */
  get from() {
    return env("EMAIL_FROM");
  },
  /** Lettermint route for essays: newsletters go out on a broadcast route */
  get route() {
    return env("EMAIL_ROUTE") ?? "broadcast";
  },
  /** signing secret for bounce and complaint reports */
  get webhookSecret() {
    return env("LETTERMINT_WEBHOOK_SECRET");
  },
  /** emails a month; null = Publik sets no limit */
  get monthlyLimit(): number | null {
    const n = Number(env("EMAIL_MONTHLY_LIMIT") ?? NaN);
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

/** The server has a key and a sender address. */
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
