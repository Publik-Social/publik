# Signup for hosted Publik

The small service behind **publik.social/start**: people pick a username and an
address, get 14 free days, and then pay €9 a month through
[Mollie](https://www.mollie.com) (Amsterdam, EU). It has no framework and one
dependency (`nodemailer`, for SMTP). It uses Node's built-in SQLite, like Publik.

Setting up each Publik is still done by hand. This service tells you when to,
and emails the person once you have.

## How a signup goes

1. **/start**: username, address (defaults to the username) and email. Addresses
   are unique, reserved names (`www`, `admin`, `hello`…) are refused, and there's
   a honeypot plus a limit of 5 signups an hour per IP.
2. The person gets a welcome email with a link to their **account page**
   (`/account/<secret>`). You get an email saying a Publik needs setting up.
3. You create the Publik on the server, then run
   `npm run admin -- ready <address> <setup-code>`. That starts the 14-day trial
   and emails the person their setup link (`https://<address>.publik.social/setup?code=…`).
4. On **day 10** the daily job emails a reminder with the account link.
5. On the account page they press **Add payment**. Mollie takes the first €9
   (card, SEPA direct debit or Klarna), which creates a mandate. The webhook then
   creates a monthly Mollie subscription that **starts when the trial ends**, so
   paying early doesn't cost free days.
6. No payment by day 14: the daily job marks it **paused** and emails you to pause
   the site. After 30 days paused, it emails you once that it can be deleted.
7. **Cancel** on the account page stops the Mollie subscription. The site stays
   up until the paid month ends, then it's paused the same way.

Statuses: `waiting` → `trial` → `active` (or `paused`) → `cancelled` → `paused` → `deleted`.
Paused or cancelled people can pay again from the same account page.

## Run it

```sh
cd signup
npm install
npm test            # end-to-end test against a fake Mollie, no network
npm start           # http://localhost:8787/start, emails print to the console
```

## Settings (environment)

| Variable | Default | What it is |
| --- | --- | --- |
| `PORT` | `8787` | Port to listen on |
| `SIGNUP_BASE_URL` | `http://localhost:8787` | Public URL, used in emails and Mollie links, e.g. `https://publik.social` |
| `HOSTED_DOMAIN` | `publik.social` | Publiks live at `<address>.<this>` |
| `SIGNUP_DB` | `./signup.sqlite` | SQLite file. Back it up with the Publik data. |
| `ADMIN_EMAIL` | (none) | Where signup, payment and pause notices go |
| `MAIL_FROM` | `Publik <hello@publik.social>` | Sender |
| `SMTP_URL` | (none: print to console) | e.g. `smtps://user:pass@smtp.provider.eu:465` |
| `MOLLIE_API_KEY` | (none) | `test_…` while testing, `live_…` for real |
| `PRICE_EUR` | `9.00` | Monthly price, including VAT |
| `TRIAL_DAYS` / `REMINDER_DAY` | `14` / `10` | Trial length and reminder day |
| `PAUSED_KEEP_DAYS` | `30` | How long paused Publiks are kept |
| `TRUST_PROXY` | off | Set to `1` behind Caddy so rate limits see real IPs |

## On the server

Caddy serves the landing page and sends the dynamic paths here:

```caddyfile
publik.social {
	@signup path /start /start/* /account/* /mollie/*
	reverse_proxy @signup localhost:8787
	root * /srv/publik/landing
	file_server
}
```

Run `npm run daily` once a day (cron or a systemd timer), for example at 09:00
Stockholm time. Mollie must be able to reach `https://publik.social/mollie/webhook`.

## Admin

```sh
npm run admin -- list
npm run admin -- show <address>
npm run admin -- ready <address> <setup-code>
npm run admin -- deleted <address>
```

## Not done yet

- **Change card** while subscribed. For now, a person with a failed payment can
  cancel and press **Start again**, or you can help by email.
- **Automatic setup**: the webhook could call the provisioning script instead of
  emailing you (step 9 of the plan).
- **Receipts with VAT details**. Mollie doesn't send invoices for subscriptions,
  so the receipt email is plain text. A proper VAT receipt is needed before launch.
- Terms and privacy pages to link from the form.
