// All settings come from the environment, so the same code runs in test,
// on a laptop and on the hosting server.
const env = process.env;

export const config = {
  port: Number(env.PORT ?? 8787),
  // Public base URL of this service, used in emails and Mollie redirects.
  baseUrl: (env.SIGNUP_BASE_URL ?? "http://localhost:8787").replace(/\/$/, ""),
  // Hosted Publiks live at <address>.<hostedDomain>.
  hostedDomain: env.HOSTED_DOMAIN ?? "publik.social",
  dbPath: env.SIGNUP_DB ?? "./signup.sqlite",
  // Where signup notifications go (Anna).
  adminEmail: env.ADMIN_EMAIL ?? "",
  mailFrom: env.MAIL_FROM ?? "Publik <hello@publik.social>",
  // smtp://user:pass@host:587 — or empty to print emails to the console.
  smtpUrl: env.SMTP_URL ?? "",
  mollieKey: env.MOLLIE_API_KEY ?? "",
  mollieBase: (env.MOLLIE_API_BASE ?? "https://api.mollie.com/v2").replace(/\/$/, ""),
  price: env.PRICE_EUR ?? "9.00",
  get priceLabel() { return this.price.replace(/\.00$/, ""); },
  trialDays: Number(env.TRIAL_DAYS ?? 14),
  reminderDay: Number(env.REMINDER_DAY ?? 10),
  // Days a paused Publik is kept before Anna deletes it.
  pausedKeepDays: Number(env.PAUSED_KEEP_DAYS ?? 30),
  // Behind Caddy, read the client address from X-Forwarded-For.
  trustProxy: env.TRUST_PROXY === "1",
  // Folder with the landing page fonts.
  fontsDir: env.FONTS_DIR ?? new URL("../../landing/fonts/", import.meta.url).pathname,
};
