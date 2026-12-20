import { db } from "@/db/client";

/**
 * Spike seed: a few rows of every kind so the archive reads like a real
 * home. Media are tiny inline SVG data URIs — no object storage yet
 * (brief §6: volume/S3 lands when it's needed).
 */
const svg = (fill: string, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="${fill}"/><text x="420" y="270" font-family="serif" font-size="120" fill="rgba(255,255,255,0.85)" text-anchor="middle">${label}</text></svg>`,
  )}`;

const MOCK_IMAGE_1 = svg("#5a6749", "◐");
const MOCK_IMAGE_2 = svg("#7c6a58", "◑");
const MOCK_IMAGE_3 = svg("#42566b", "◒");
const MOCK_IMAGE_4 = svg("#6b5042", "◓");

const recent = (minutesAgo: number) =>
  new Date(Date.now() - minutesAgo * 60_000).toISOString();

const soon = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();

type SeedMedia = {
  path: string;
  mime: string;
  alt_text?: string;
  media_type?: "image" | "video";
};

type SeedRow = {
  id: string;
  kind: "note" | "photo" | "article" | "video" | "story";
  title?: string;
  body: string;
  url?: string;
  published_at: string;
  expires_at?: string;
  media?: SeedMedia[];
};

const ROWS: SeedRow[] = [
  {
    id: "a1b2c3d4",
    kind: "note",
    body: "Morning walk before the first meeting. The light through the kitchen window was the colour of weak coffee — someone should name it.",
    published_at: recent(25),
  },
  {
    id: "b2c3d4e5",
    kind: "photo",
    body: "Studio corner, four frames. Same chair, four kinds of afternoon.",
    published_at: recent(180),
    media: [
      { path: MOCK_IMAGE_1, mime: "image/svg+xml", alt_text: "Reading chair by the window, morning sun" },
      { path: MOCK_IMAGE_2, mime: "image/svg+xml", alt_text: "The same chair, overcast" },
      { path: MOCK_IMAGE_3, mime: "image/svg+xml", alt_text: "The same chair, lamp lit" },
      { path: MOCK_IMAGE_4, mime: "image/svg+xml", alt_text: "The same chair after dark" },
    ],
  },
  {
    id: "c3d4e5f6",
    kind: "article",
    title: "Owning the handle",
    body:
      "What changes when your name is the domain — not the platform's subdomain. " +
      "Notes on moving @anna@loverus.se between homes without ever losing the address, " +
      "and why /.well-known redirects are the quiet hero of the fediverse.",
    url: "https://loverus.se/essays/owning-the-handle",
    published_at: recent(60 * 27),
  },
  {
    id: "d4e5f6a7",
    kind: "story",
    body: "Two minutes of afternoon light.",
    published_at: recent(15),
    expires_at: soon(60 * 22),
    media: [
      { path: MOCK_IMAGE_3, mime: "image/svg+xml", alt_text: "Afternoon light across the studio floor" },
    ],
  },
  {
    id: "e5f6a7b8",
    kind: "video",
    body: "Fifty seconds of the garden in October wind. No sound; the mic died.",
    published_at: recent(60 * 5),
    media: [
      {
        path: svg("#2f3b46", "▶"),
        mime: "image/svg+xml",
        alt_text: "Video poster: bare birch against grey sky",
        media_type: "video",
      },
    ],
  },
  {
    id: "f6a7b8c9",
    kind: "note",
    body: "Calm feed experiment, day 3: no numbers anywhere except the unread count, which sits in one place and does not fight you.",
    published_at: recent(60 * 9),
  },
  {
    id: "a7b8c9d0",
    kind: "story",
    body: "Expired story — filtered out of the feed unless you ask for stories.",
    published_at: recent(60 * 30),
    expires_at: recent(60),
  },
];

const insertMany = db.prepare(
  `INSERT OR IGNORE INTO posts (id, kind, title, body, url, published_at, expires_at)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
);
const insertMedia = db.prepare(
  `INSERT OR IGNORE INTO media (id, post_id, position, media_type, mime, path, alt_text)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
);

export function seedIfEmpty(): void {
  // sample posts only when asked for (PUBLIK_DEMO=1, development only): a new
  // Publik starts empty, and sample posts confused people trying it out
  if (process.env.NODE_ENV === "production" || process.env.PUBLIK_DEMO !== "1") return;
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM posts").get() as { n: number };
  if (n > 0) return;
  for (const row of ROWS) {
    insertMany.run(row.id, row.kind, row.title ?? null, row.body, row.url ?? null, row.published_at, row.expires_at ?? null);
    for (const [i, m] of (row.media ?? []).entries()) {
      insertMedia.run(
        crypto.randomUUID().slice(0, 8),
        row.id,
        i + 1,
        m.media_type ?? "image",
        m.mime,
        m.path,
        m.alt_text ?? null,
      );
    }
  }
}
