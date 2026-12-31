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
| `PUBLIK_UPDATE_CHECK` | `off` stops the once-a-day check for a newer release, and with it the notices and the email about security fixes. |

### Following blogs and newsletters

Paste the link to a blog, a newsletter or any site with a feed under *People*,
and its new posts arrive in *Following* among everyone else's. Publik finds the
feed (RSS or Atom) itself, reads it about once an hour, and opens the posts on
their own site. The repost button on one starts a post of your own with the
piece under it.

### Reposting with a comment

The repost button offers *Repost* and *Repost with a comment*. With a comment,
the other person's post stands as a card under your own words. They decide
whether they may be quoted: Publik asks their server first (quote posts as
Mastodon has them, FEP-044f), and until it says yes, or if it says no, your post
has a link instead. Anyone may quote your public posts, unless you blocked them;
posts for followers can't be quoted.

A link in any post is shown as a card with the page's title and picture. Your
server looks it up, and keeps a small copy of the picture for links in your own
posts, so your visitors' browsers don't ask the other site for anything.

### Meeting others on Publik

Every Publik shows a starter pack called *People on Publik*, kept at publik.social.
To be in it, tick *Suggest me to other people on Publik* at setup, or turn it on
in *Settings → Privacy and reading*. It's off unless you do. Your Publik then says
so in its public NodeInfo and sends publik.social its address, nothing else;
publik.social has a look, adds you, and checks once a day that you still want it.
Turn it off and you're taken out.

### Essays by email

*These steps are for a Publik you run yourself. If publik.social hosts yours,
there is nothing to set up.*

Readers can get your new essays and newsletters (your own posts, other people's and links, put together by you) in their inbox. They sign up in the follow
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

*Manage → Email list → Welcome email* writes to everyone who signs up: your own
words, and up to three essays to start with. It's off until you turn it on.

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
anything. The answer can also have `"friends": [{"handle", "invited"}]`: people
who signed up from the owner's invitation and are set up now, or with `invited`
the one who invited the owner. Each becomes a row in Activity (`lib/arrivals.ts`).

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

Your copy of Publik never updates itself. It looks once a day whether a new
release is out, and tells you in Activity and in *Settings → Account*, with a
link to what changed. Security fixes are marked as such; install those as soon
as you can.

If you've connected Lettermint for essays by email, *Settings → Account* can also
email you when a security fix is out. You can also follow the releases on GitHub:
*Watch → Custom → Releases*, or [the feed](https://github.com/publik-social/publik/releases.atom).

To update:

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

1. Bump the version with `npm version 0.2.0 --no-git-tag-version`.
2. Write what changed in `releases/v0.2.0.md`, for the people who run a copy:
   what's new, and anything they have to do. The first line, `# Publik 0.2.0`,
   becomes the title. **For a security fix, put "security" in that line**, like
   `# Publik 0.2.1: security fix`: copies then mark it as urgent and email the
   owners who asked for that.
3. Merge both to `main`, then tag that commit and push the tag:
   `git tag v0.2.0 && git push origin v0.2.0`. Or make the tag on GitHub, under
   *Releases → Draft a new release*; leave the notes empty, they're filled in.

The Docker workflow does the rest. It publishes `ghcr.io/publik-social/publik` as
`0.2.0`, `0.2` and `latest`, checks that anyone can download it, and then
publishes the GitHub release with your notes. Copies see it within a day. To try the
whole build without publishing, run the workflow by hand (*Actions → Docker
image → Run workflow*).

The very first time, the image is private until someone opens it up: on GitHub,
*publik-social → Packages → publik → Package settings → Change visibility →
Public*. The workflow stops at its check until then; re-run the failed job
afterwards.

## License

Publik is free software under the [GNU Affero General Public License,
version 3 or later](LICENSE). You can run it, change it and share it. If you
run a changed version for other people, you share your changes too.

The fonts in `public/fonts` (Geist, Geist Mono, Newsreader, Instrument
Serif, Fraunces, DM Sans, Space Grotesk, Caveat) are under the
SIL Open Font License.
