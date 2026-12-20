# publik.social landing page

A single static page (`index.html`, self-hosted fonts in `fonts/`, `favicon.svg`).
It is separate from the Publik app: nothing in `app/`, `lib/` or the build imports it,
so it doesn't change loverus.se.

- No build step, no JavaScript framework, no cookies, no analytics, no third-party requests.
  The only script fills in the "Follow Publik from your app" link and the Copy button.
- Fonts: Newsreader, Geist and Geist Mono (OFL), the same files as `public/fonts/`.
- Light and dark follow the visitor's system setting, using the app's own palettes.

Preview locally: open `landing/index.html` in a browser, or `npx serve landing`.

## Before launch
- `/start` (Start your free trial) needs the hosted signup.
- The follow box points at `@hello@publik.social`, which doesn't exist yet.
- The letter in section VI is a placeholder for Anna's own words.
- The page says "free software": the repo needs a LICENSE first.
- Hosting publik.social: any static host works (for example a Render static site with
  `landing` as the publish directory). Not set up yet.
