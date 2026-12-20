# Publik

`publik.social` — a calm, design-led, single-actor Fediverse publishing app built on [Fedify](https://fedify.dev).

One actor on one custom domain (`handle@domain`): a unified composer, a single-column archive, and a calm inbox — replacing a GoToSocial + Pixelfed + Redis + workers stack with one editorial workspace. Product principles and the roadmap live in the project brief (Obsidian: `10 Projects/Publik`); this repo carries the implementation.

## Stack

- **Next.js 16** (App Router) + **TypeScript**
- **Fedify 2** via `@fedify/next` — federation middleware in `proxy.ts`, dispatchers in `federation/`
- **shadcn/ui** (radix, vega preset) for components
- **SQLite** via `node:sqlite` — Fedify KV, actor keys, followers, and the canonical `posts`/`media` store in one file (`data/publik.db`)

## Surfaces (milestone 1)

- `/` — single-column archive with format filters (All/Notes/Photos/Articles/Videos/Stories) and a Stories strip
- `/compose` — unified composer: format picker, alt-text prompts, canonical URL for articles
- Federation: WebFinger, actor JSON, outbox, `/posts/{id}` Note objects (photos as `Image` attachments with alt text)

## Content formats → ActivityPub mapping

| Format | Fedify mapping | State |
|---|---|---|
| Note | `Note` | served |
| Photo | `Note` + `Image` attachments | served |
| Article | `Article` | milestone 2 |
| Video | `Video` + poster | milestone 2 (size-capped, no server transcoding) |
| Story | local-only, TTL | by design (no AP standard) |

## Getting started

```sh
npm install
npm run dev        # http://localhost:3000
```

Open the site and it asks for your name, handle and password (`/setup`).
Nothing needs to be configured first. Optional settings in `.env.local`:

```
PUBLIC_ORIGIN=https://example.com  # your domain (default http://localhost:3000; RENDER_EXTERNAL_URL on Render)
DB_PATH=./data/publik.db           # database; uploads go in uploads/ beside it
SETUP_CODE=…                       # if set, /setup asks for this code, so nobody else can claim a new site
ACTOR_HANDLE=anna                  # fixes the handle instead of asking for it at setup
AUTH_PASSWORD=…                    # fixes the password instead of setting it at setup
PUBLIK_UPDATE_CHECK=off            # don't check GitHub once a day for a newer release
```

Setup runs once. After that, `/setup` sends people to the sign-in page.

Verify federation locally:

```sh
curl -H "Accept: application/jrd+json" "http://localhost:3000/.well-known/webfinger?resource=acct:anna@localhost:3000"
curl -H "Accept: application/activity+json" http://localhost:3000/users/anna
```

For a public test, use the Fedify CLI: `npx @fedify/cli tunnel 3000`.

## Deploying (Render, loverus.se)

Publik needs a server that is always on: other servers post to its inbox, its
delivery queue runs in the process, and the database and uploads must survive
deploys. A static or serverless host can't run it. `render.yaml` describes
the setup.

1. **Create it.** In Render: *New → Blueprint*, choose this repo. Render reads
   `render.yaml` and asks for `AUTH_PASSWORD` (your sign-in password). It
   creates the web service (Starter plan) with a 1 GB disk mounted at
   `/opt/render/project/src/data`, where the database and `uploads/` live.
2. **Point the domain.** Under the service's *Settings → Custom Domains*,
   Render lists the records to add for `loverus.se` (an `A` record for the
   bare domain, a `CNAME` for `www`). Add exactly those at the registrar
   (NordName) and wait for Render to verify and issue the certificate.
3. **Check it.** Once `https://loverus.se` loads:

   ```sh
   curl -H "Accept: application/jrd+json" "https://loverus.se/.well-known/webfinger?resource=acct:anna@loverus.se"
   ```

   should name `https://loverus.se/users/anna`. Then search for
   `@anna@loverus.se` from a Mastodon account and follow it.

Notes:

- Every push to `main` deploys. With a disk attached, a deploy takes the
  site offline for a few seconds; servers that tried to deliver retry.
- Render snapshots the disk daily (*Disks* tab) — that is the backup. For an
  extra copy, open the service's *Shell* and run
  `node -e "new (require('node:sqlite').DatabaseSync)('data/publik.db').exec(\"VACUUM INTO 'data/backup.db'\")"` (a plain copy can
  miss recent writes, the database runs in WAL mode).
- `PUBLIC_ORIGIN` and `ACTOR_HANDLE` are your fediverse address. Don't change
  them once people follow you; their servers would lose track of you.

## Updating

Your copy of Publik never updates itself. When a new release is out,
Settings says so, with a link to what changed. To update:

- **Docker** (Sliplane, Hetzner, your own server): pull the newest
  `ghcr.io/annaloverus/publik` image and restart. Your data in `/data` stays.
- **Render**: open the service and choose *Manual Deploy → Deploy latest
  commit*, after updating your copy of the repository to the release.

Download everything (Settings) before a big update, to have a backup.

## Releasing

Other people's copies follow releases, not `main`:

1. Bump `version` in `package.json` (and `package-lock.json`, via
   `npm version 0.2.0 --no-git-tag-version`) and commit.
2. Tag and push: `git tag v0.2.0 && git push origin v0.2.0`. The Docker
   workflow publishes `ghcr.io/annaloverus/publik` as `0.2.0`, `0.2` and
   `latest`.
3. Create a GitHub release for the tag with short notes on what changed.
   Copies see it in Settings within a day.

## Roadmap

1. ~~UX & Schema Spike~~ (this repo, initial commit)
2. Local Fedify prototype — outbox `Create` delivery, followers collection, `fedify lookup`/`tunnel` verification
3. Parallel cutover on `loverus.se` — preserves `/.well-known/*` and existing followers
4. Packaging — BYO-VPS installer + one-click PaaS template

## Disclaimer

Spike software. Media uploads are stored as data URIs; no server-side video transcoding, no real delivery queue yet.
