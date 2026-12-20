/**
 * publik.social itself runs this app in "site" mode (PUBLIK_SITE=1): the
 * home page becomes the landing page, and /start, /account/… and the
 * Mollie webhook are served. Every other Publik copy leaves it off, and
 * those routes 404.
 */
const env = process.env;

export const site = {
  get enabled() {
    return env.PUBLIK_SITE === "1";
  },
  /** hosted Publiks live at <address>.<hostedDomain> */
  hostedDomain: env.HOSTED_DOMAIN ?? "publik.social",
  /** this site's own origin, for links in emails and Mollie redirects */
  baseUrl: (env.PUBLIC_ORIGIN ?? "http://localhost:3000").replace(/\/$/, ""),
  price: env.PRICE_EUR ?? "9.00",
  get priceLabel() {
    return this.price.replace(/\.00$/, "");
  },
  trialDays: Number(env.TRIAL_DAYS ?? 14),
  reminderDay: Number(env.REMINDER_DAY ?? 10),
  pausedKeepDays: Number(env.PAUSED_KEEP_DAYS ?? 30),
  adminEmail: env.ADMIN_EMAIL ?? "",
  mailFrom: env.MAIL_FROM ?? "Publik <hello@publik.social>",
  /** smtp(s)://user:pass@host:port, or empty to print emails to the log */
  smtpUrl: env.SMTP_URL ?? "",
  mollieKey: env.MOLLIE_API_KEY ?? "",
  mollieBase: (env.MOLLIE_API_BASE ?? "https://api.mollie.com/v2").replace(/\/$/, ""),
  /** bearer token for /api/signup/* (the daily job and admin commands) */
  secret: env.SIGNUP_SECRET ?? "",
};
