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

`.env.local` (see `.env.example`):

```
ACTOR_HANDLE=anna
PUBLIC_ORIGIN=http://localhost:3000
DB_PATH=./data/publik.db
```

Verify federation locally:

```sh
curl -H "Accept: application/jrd+json" "http://localhost:3000/.well-known/webfinger?resource=acct:anna@localhost:3000"
curl -H "Accept: application/activity+json" http://localhost:3000/users/anna
```

For a public test, use the Fedify CLI: `npx @fedify/cli tunnel 3000`.

## Roadmap

1. ~~UX & Schema Spike~~ (this repo, initial commit)
2. Local Fedify prototype — outbox `Create` delivery, followers collection, `fedify lookup`/`tunnel` verification
3. Parallel cutover on `loverus.se` — preserves `/.well-known/*` and existing followers
4. Packaging — BYO-VPS installer + one-click PaaS template

## Disclaimer

Spike software. Media uploads are stored as data URIs; no server-side video transcoding, no real delivery queue yet.
