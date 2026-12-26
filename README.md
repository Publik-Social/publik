# Publik

Your own social site. Post notes, photos, essays, videos and stories at your
own address, and people follow you from Mastodon and the rest of the
Fediverse without joining anything. One person per Publik, and everything
you post stays yours: you can download all of it at any time.

Don't want to run it yourself? Host with us at [publik.social](https://publik.social).

## Run it yourself

Publik is one small server that has to stay online, because other servers
deliver posts and follows to it around the clock. You need a host that runs
a Docker image and keeps a disk, which costs about €3 to €11 a month. A
laptop or a free plan that goes to sleep won't work.

Whichever host you choose, the steps are the same:

1. Run the image `ghcr.io/publik-social/publik:latest` on port 3000.
2. Give it a disk (volume) mounted at `/data`. Your posts, photos and
   settings all live there, so it survives updates.
3. Open the address the host gives you. Publik asks for your name, your
   handle and a password, and you're in.

We suggest one of these EU hosts. Each runs the image with a disk that is
kept, for a fixed monthly price:

| Host | Where | From | Good to know |
|---|---|---|---|
| [Sliplane](https://sliplane.io) | Germany (servers in Germany or Finland) | €9 a month | Simplest. Daily backups of the disk. |
| [Elestio](https://elest.io) | Ireland (servers at Hetzner or Netcup in Europe) | about $11 a month | Fully managed, with backups and updates of the server. |
| [Hostim.dev](https://hostim.dev) | Germany | €2.50 a month | Cheapest. A young, small company. |

On each, create a service from the image `ghcr.io/publik-social/publik:latest`
with port 3000, add a volume (disk) mounted at `/data`, deploy, and open the
address it gives you. Any other host that runs a Docker image with a disk
works too; [`deploy/render.yaml`](deploy/render.yaml) sets it up on Render.

### Your own server

```yaml
# compose.yaml
services:
  publik:
    image: ghcr.io/publik-social/publik:latest
    restart: unless-stopped
    ports: ["3000:3000"]
    volumes: ["publik-data:/data"]
    environment:
      PUBLIC_ORIGIN: https://example.com
volumes:
  publik-data:
```

`docker compose up -d`, and put it behind a web server that handles https
(Caddy does it in two lines).

### Your address

Your Fediverse address is `@handle@domain`. Publik uses the address your
host gives you until you set `PUBLIC_ORIGIN` to your own domain:

1. Buy a domain at any registrar.
2. In your host's settings, add the domain. The host shows one or two DNS
   records; add exactly those at your registrar.
3. Set `PUBLIC_ORIGIN=https://your-domain` and restart.

Choose the address before people follow you. If it changes later, their
servers lose track of you.

### Settings

All optional. Set them as environment variables on your host.

| Setting | What it does |
|---|---|
| `PUBLIC_ORIGIN` | Your address, like `https://example.com`. Default: the address the site was set up on (`RENDER_EXTERNAL_URL` on Render). |
| `SETUP_CODE` | When set, the setup screen asks for this code, so nobody else can claim a new site before you do. |
| `DB_PATH` | Where the database lives. Default in the image: `/data/publik.db`. Uploads go in `uploads/` beside it. |
| `ACTOR_HANDLE` | Fixes the handle instead of asking for it at setup. |
| `FOLLOW_ON_SETUP` | Comma-separated addresses the new Publik follows right after setup, e.g. `@team@publik.social`. Used by hosted copies so the feed isn't empty on day one. |
| `AUTH_PASSWORD` | Fixes the password instead of setting it at setup. |
| `STORAGE_LIMIT_GB` | How much space uploads may take, like `10`. When it's full, new photos and videos are refused; nothing is deleted. Default: no limit. *Settings → Account* shows what's used either way. |
| `STORAGE_MORE_URL` | Where *Add more* beside that counter goes, if you host Publik for others and sell more space. |
| `PUBLIK_HOSTED_BY` | Your name or site, if you host Publik for others. Settings then doesn't ask them to change things on the server. |
| `PUBLIK_UPDATE_CHECK` | `off` stops the once-a-day check for a newer release. |

### Essays by email

*These steps are for a Publik you run yourself. If publik.social hosts yours,
there is nothing to set up.*

Readers can get your new essays in their inbox. They sign up in the follow
box on your page and confirm once. The list stays in your Publik, and nothing
tracks who opens what. Emails go out through [Lettermint](https://lettermint.co)
(Netherlands), with your own account:

1. In Lettermint, add the domain you want to send from and the DNS records it
   shows. A subdomain such as `letters.example.com` keeps newsletters apart
   from your normal mail.
2. Create a project for both transactional and broadcast email, and copy an
   API token from it.
3. In Publik, open *Settings → Features → Essays by email* and paste the token
   and the address to send from. You get a test email, and it's on.
4. The same page shows how to add a webhook, so Publik stops writing to
   addresses that don't work.

Your readers' list from Substack or another newsletter service can come along:
*Manage → Email list → Import a list*.

If you'd rather keep the token on the server, set these instead. They win over
what's in Settings, and "Download everything" leaves the token out either way.
For the webhook, use `https://your-domain/api/email/webhook` with the events
hard bounced, spam complaint and unsubscribed.

| Setting | What it does |
|---|---|
| `LETTERMINT_TOKEN` | The project's API token. |
| `EMAIL_FROM` | The address essays come from, like `you@letters.example.com`. |
| `LETTERMINT_WEBHOOK_SECRET` | The webhook's signing secret. |
| `EMAIL_ROUTE` | The Lettermint route essays use. Default: `broadcast`. |
| `EMAIL_MONTHLY_LIMIT` | Stop at this many emails a month. Default: no limit. |
| `EMAIL_MORE_URL` | Where *Add more* in Settings goes, if you host Publik for others and sell more emails. |

### Support from readers

Readers can pay you a few euros every month or year, straight to your own
[Mollie](https://www.mollie.com) account (Netherlands). Publik takes no share.
Mollie only accepts registered businesses in the EEA, Switzerland and the UK;
a one-person business is enough, and *Settings → Support* links to where you
register one.

1. Set up *Essays by email* first: receipts go out the same way.
2. In Mollie, turn on cards or SEPA Direct Debit, then copy an API key. The
   test key lets you try everything: only you see the support page then.
3. Paste the key in *Settings → Support*, fill in your business details and
   turn it on.

Once support is on, an essay can be for supporters: choose *Supporters* when you
publish, and put the line where the opening ends. Everyone gets the opening, on
your site, by email, in RSS and on other servers; supporters read on, with a
sign-in link by email.

Coming from Substack? Readers who pay there by card pay into your own Stripe
account, and *Manage → Support → Coming from Substack?* brings them along: they
read on and go on paying, and Substack's 10% can be removed. Publik uses Stripe
only for those payments. Readers who pay in Substack's iPhone app can't be
moved by anyone; they can read until their time ends.

You're the seller, so VAT and bookkeeping are yours. Mollie needs to reach
`https://your-domain/api/support/webhook`; nothing to set up there. Before you
delete a Publik with supporters, use *Stop all payments*, or Mollie goes on
charging them.

| Setting | What it does |
|---|---|
| `SUPPORT` | `off` closes support to anyone new, for hosting Publik for others. Readers who already pay can still cancel. |
| `MOLLIE_API_BASE` | Another address for Mollie's API, for testing. |
| `STRIPE_API_BASE` | The same for Stripe. |

Everything is free when you run Publik yourself. Hosting Publik for others can
come in plans: with `PUBLIK_HOSTED_BY` set to your domain, a copy asks
`https://<domain>/api/plan` with its own `PLAN_KEY` what its owner's plan
includes: `"community"` (support from readers), and
`"limits": {"groups", "members", "emails", "storageGb"}`, which win over
`EMAIL_MONTHLY_LIMIT` and `STORAGE_LIMIT_GB`. When the answer says `"paused": true`, because the plan has ended, the
copy hides itself: visitors and other servers are told to try later, and the
owner can still sign in, download everything and start again. Nothing is
deleted.

The question carries two yes-or-no answers, `{"setup", "posted"}`: whether the
copy is set up and whether anything has been posted, so the host can send
the right getting-started email. A copy without `PUBLIK_HOSTED_BY` tells nobody
anything.

### Visitor numbers

Publik counts no visits itself. If you have an account with
[Plausible](https://plausible.io) (Estonia), or run Plausible on your own
server, add your site there and connect it in *Settings → Features → Visitor
numbers*. There is no script to install: your pages tell your own Publik that
they were opened, and Publik passes it on to Plausible. It sends the address of
the public page, the site the visitor came from, and their browser and IP
address, which Plausible needs to tell visitors apart. There are no cookies.

You aren't counted while you're signed in, and neither is anyone whose browser
sends Global Privacy Control or Do Not Track. Everyone who is counted sees a line
about it at the foot of the page. Plausible's numbers for time on page and scroll
depth need its own script, so they stay empty.

### Forgot your password?

Open your host's console for the Publik service (or run
`docker exec -it <container> sh` on your own server) and run:

```sh
npm run reset-password
```

It asks for a new password and signs out every device. When signed in, you
can change your password in Settings.

### Backups and moving

*Settings → Download everything* gives you one file with all your posts,
photos, videos and followers, plus a readable copy that works without
Publik. To move to another host, choose *Start from a download* on the new
Publik's setup screen and pick that file. Many hosts also snapshot the disk
daily.

## Updating

Your copy of Publik never updates itself. When a new release is out,
Settings says so, with a link to what changed. To update:

- **Docker** (most hosts, your own server): pull the newest
  `ghcr.io/publik-social/publik` image and restart. Your data in `/data` stays.
- **Render**: open the service and choose *Manual Deploy → Deploy latest
  reference*.

Download everything first before a big update, to have a backup.

## Developing

Next.js 16 (App Router) and TypeScript, [Fedify](https://fedify.dev) 2 for
the Fediverse (`proxy.ts`, `federation/`), shadcn/ui and Tailwind 4, and
SQLite through `node:sqlite`: one file holds Fedify's store, the actor keys,
posts and media rows. Node 26 (`.node-version`).

```sh
npm install
npm run dev        # http://localhost:3000
```

The first visit asks for your name, handle and password (`/setup`). Nothing
needs to be configured first; the settings above work in `.env.local`.
`PUBLIK_DEMO=1` fills an empty database with a few sample posts.

Check federation locally:

```sh
curl -H "Accept: application/jrd+json" "http://localhost:3000/.well-known/webfinger?resource=acct:you@localhost:3000"
curl -H "Accept: application/activity+json" http://localhost:3000/users/you
```

For a public test, use the Fedify CLI: `npx @fedify/cli tunnel 3000`.

## Releasing

Other people's copies follow releases, not `main`:

1. Bump `version` in `package.json` (and `package-lock.json`, via
   `npm version 0.2.0 --no-git-tag-version`) and commit.
2. Tag and push: `git tag v0.2.0 && git push origin v0.2.0`. The Docker
   workflow publishes `ghcr.io/publik-social/publik` as `0.2.0`, `0.2` and
   `latest`.
3. Create a GitHub release for the tag with short notes on what changed.
   Copies see it in Settings within a day.

## License

Publik is free software under the [GNU Affero General Public License,
version 3 or later](LICENSE). You can run it, change it and share it. If you
run a changed version for other people, you share your changes too.

The fonts in `public/fonts` (Geist, Geist Mono, Newsreader, Instrument
Serif, Fraunces, DM Sans, Space Grotesk, Caveat) are under the
SIL Open Font License.
