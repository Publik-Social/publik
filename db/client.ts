/**
 * Canonical content store: one `posts` table with a `kind`
 * discriminator, `media` rows for photo/video attachments. SQLite in v1 —
 * the DDL is kept portable so managed Postgres is a migration, not a redesign.
 */
import { mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { kindForMedia, mediaFromJson } from "../lib/attachments";
import { hasHashtag } from "../lib/hashtags";
import { matches, searchWords } from "../lib/search-words";
import { videoSize } from "../lib/video-size";

/** Everything she owns on disk sits in one folder: the database and, beside
 * it, her uploads. On a host that folder is the persistent disk (DB_PATH). */
// read straight from the environment, not lib/config: config reads the
// settings table, so importing it here would be a circular import
export const DB_PATH = process.env.DB_PATH ?? "./data/publik.db";
const DATA_DIR = path.dirname(path.resolve(DB_PATH));
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
// a fresh checkout or a build machine has no data folder yet
mkdirSync(DATA_DIR, { recursive: true });

declare global {
  var __publikDb: DatabaseSync | undefined;
}

export const db: DatabaseSync = globalThis.__publikDb ?? new DatabaseSync(DB_PATH);
globalThis.__publikDb = db;
// has_tag(text, key): whether a text has a hashtag (lib/hashtags.ts)
db.function("has_tag", { deterministic: true }, (text, key) => (hasHashtag(text == null ? null : String(text), String(key)) ? 1 : 0));
// finds(text, query): whether a text has every word of a search (lib/search-words.ts)
let asked: { query: string; words: ReturnType<typeof searchWords> } = { query: "", words: [] };
db.function("finds", { deterministic: true }, (text, query) => {
  if (asked.query !== query) asked = { query: String(query), words: searchWords(String(query)) };
  return text != null && matches(String(text), asked.words) ? 1 : 0;
});

// several processes open the same file (next build's page-data workers,
// a build next to the running server): wait for a lock instead of failing
// at once with "database is locked". A running server waits 5 seconds at most,
// because it answers nobody meanwhile; setting up may queue behind many others
const WAIT = "PRAGMA busy_timeout = 5000";
const WAIT_TO_SET_UP = "PRAGMA busy_timeout = 60000";
db.exec(WAIT_TO_SET_UP);
// SQLite doesn't wait for a lock here: when several processes make the file
// at once, all but one are told "database is locked" straight away
for (let tries = 0; ; tries++) {
  try {
    db.exec("PRAGMA journal_mode = WAL");
    break;
  } catch (error) {
    if ((error as { errcode?: number }).errcode !== 5 || tries >= 100) throw error;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
}
db.exec("PRAGMA foreign_keys = ON");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS posts (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('note', 'photo', 'article', 'video', 'story', 'episode')),
  title         TEXT,
  body          TEXT NOT NULL DEFAULT '',
  url           TEXT,
  visibility    TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'unlisted', 'private')),
  published_at  TEXT,
  expires_at    TEXT,
  federated_at  TEXT,
  delivery_state TEXT NOT NULL DEFAULT 'ok',
  edited_at     TEXT,
  in_reply_to   TEXT,
  reply_to_actor TEXT,
  reply_to_handle TEXT,
  -- full articles written in Publik (a link-out article only has url)
  subtitle      TEXT,
  content_html  TEXT,
  -- an essay for supporters: what comes after the opening (lib/supporters-line.ts)
  rest_html     TEXT,
  slug          TEXT,
  cover_media_id TEXT,
  -- set while she keeps it pinned to her profile (lib/pins.ts)
  pinned_at     TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS media (
  id          TEXT PRIMARY KEY,
  post_id     TEXT REFERENCES posts(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL DEFAULT 1,
  media_type  TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video', 'audio')),
  mime        TEXT NOT NULL DEFAULT 'image/*',
  path        TEXT NOT NULL,
  alt_text    TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_post_position ON media(post_id, position);
-- media can now be uploaded before it is attached to a post (post_id NULL)

CREATE TABLE IF NOT EXISTS actor_keys (
  identifier  TEXT NOT NULL,
  idx         INTEGER NOT NULL DEFAULT 0,
  private_jwk TEXT NOT NULL,
  public_jwk  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (identifier, idx)
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- her followers (written when a Follow arrives). Never dropped: this IS her audience.
CREATE TABLE IF NOT EXISTS followers (
  follower_uri    TEXT PRIMARY KEY,
  inbox_uri       TEXT NOT NULL,
  shared_inbox    TEXT,
  follow_activity TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS following (
  actor_uri     TEXT PRIMARY KEY,
  handle        TEXT,
  name          TEXT,
  state         TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'accepted')),
  follow_activity TEXT,
  followed_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Follows waiting for her approval (only when "Approve new followers" is on).
-- Accepting moves the row into followers; declining deletes it.
CREATE TABLE IF NOT EXISTS follow_requests (
  actor_uri       TEXT PRIMARY KEY,
  inbox_uri       TEXT NOT NULL,
  shared_inbox    TEXT,
  follow_activity TEXT NOT NULL,
  handle          TEXT,
  name            TEXT,
  avatar          TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS inbox_items (
  id            TEXT PRIMARY KEY,
  activity_type TEXT NOT NULL,
  activity_id   TEXT,
  actor_uri     TEXT NOT NULL,
  actor_name    TEXT,
  actor_avatar  TEXT,
  actor_handle  TEXT,
  object_uri    TEXT,
  kind          TEXT,
  summary       TEXT,
  content       TEXT,
  media_json    TEXT,
  in_reply_to   TEXT,
  is_mention    INTEGER NOT NULL DEFAULT 0,
  direct        INTEGER NOT NULL DEFAULT 0,
  occurred_at   TEXT,
  object_json   TEXT,
  read_at       TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_inbox_occurred ON inbox_items(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbox_type ON inbox_items(activity_type);
-- posts SHE liked (outbound Like); activity_id is what an Undo references
CREATE TABLE IF NOT EXISTS likes_sent (
  object_uri  TEXT PRIMARY KEY,
  author_uri  TEXT NOT NULL,
  activity_id TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- remote profiles viewed in Publik (short-lived cache of what was fetched)
CREATE TABLE IF NOT EXISTS remote_actors (
  actor_uri    TEXT PRIMARY KEY,
  handle       TEXT,
  profile_json TEXT NOT NULL,
  fetched_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS remote_actors_handle ON remote_actors(handle);

-- posts seen on remote profiles, so like/boost/reply can find their author
CREATE TABLE IF NOT EXISTS remote_objects (
  object_uri  TEXT PRIMARY KEY,
  actor_uri   TEXT NOT NULL,
  object_json TEXT NOT NULL,
  fetched_at  TEXT NOT NULL
);

-- live stories of Publik people she follows (fetched, followers-only at the source)
CREATE TABLE IF NOT EXISTS remote_stories (
  object_uri   TEXT PRIMARY KEY,
  actor_uri    TEXT NOT NULL,
  actor_name   TEXT,
  actor_handle TEXT,
  actor_avatar TEXT,
  body         TEXT NOT NULL DEFAULT '',
  media_json   TEXT NOT NULL DEFAULT '[]',
  published_at TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  fetched_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS remote_stories_actor ON remote_stories(actor_uri);

-- direct messages she sends. Kept apart from posts on purpose: they
-- must never reach her page, feed, RSS, outbox or followers.
CREATE TABLE IF NOT EXISTS direct_sent (
  id             TEXT PRIMARY KEY,
  to_actor       TEXT NOT NULL,
  to_handle      TEXT,
  to_name        TEXT,
  to_avatar      TEXT,
  in_reply_to    TEXT,
  body           TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  delivery_state TEXT NOT NULL DEFAULT 'pending'
);
CREATE INDEX IF NOT EXISTS direct_sent_to ON direct_sent(to_actor);

-- people whose direct messages go straight into Messages, besides those she
-- follows or has written to; everyone else waits in Requests (lib/direct)
CREATE TABLE IF NOT EXISTS direct_accepted (
  actor_uri   TEXT PRIMARY KEY,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- her outbound boosts (Announce), kept so Undo can embed the same id
CREATE TABLE IF NOT EXISTS boosts_sent (
  object_uri  TEXT PRIMARY KEY,
  author_uri  TEXT NOT NULL,
  activity_id TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- starter packs she made (lib/starter-packs.ts): people_json is [{ handle, name, about }]
CREATE TABLE IF NOT EXISTS starter_packs (
  slug        TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT,
  people_json TEXT NOT NULL DEFAULT '[]',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- people she muted (hidden, they don't know) or blocked (told, can't follow her): lib/muted.ts
CREATE TABLE IF NOT EXISTS muted_people (
  actor_uri   TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('mute', 'block')),
  handle      TEXT,
  name        TEXT,
  avatar      TEXT,
  block_activity TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- name and picture of people seen in her feed but never followed (lib/actor-cards.ts)
CREATE TABLE IF NOT EXISTS actor_cards (
  actor_uri   TEXT PRIMARY KEY,
  handle      TEXT,
  name        TEXT,
  avatar      TEXT,
  fetched_at  TEXT NOT NULL
);

-- her sign-in sessions (lib/auth.ts): only a hash of each cookie token is kept
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- browsers she has signed in with (lib/auth.ts knownDevice): only a hash of each mark
CREATE TABLE IF NOT EXISTS known_devices (
  token_hash  TEXT PRIMARY KEY,
  expires_at  TEXT NOT NULL
);

-- people who get her essays by email (lib/email/readers.ts). Unsubscribing
-- clears the address and keeps the row, so an old unsubscribe link still works.
CREATE TABLE IF NOT EXISTS email_readers (
  id             TEXT PRIMARY KEY,
  email          TEXT UNIQUE,
  state          TEXT NOT NULL CHECK (state IN ('pending', 'confirmed', 'unsubscribed', 'bounced', 'complained')),
  confirm_token  TEXT UNIQUE,
  leave_token    TEXT NOT NULL UNIQUE,
  confirm_sent_at TEXT,
  confirmed_at   TEXT,
  left_at        TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- one row per emailed essay (lib/email/mailings.ts): an essay goes out once.
-- The finished email is kept here while it sends, so an edit can't change it halfway.
CREATE TABLE IF NOT EXISTS email_mailings (
  id           TEXT PRIMARY KEY,
  post_id      TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  state        TEXT NOT NULL CHECK (state IN ('waiting', 'sending', 'sent', 'held', 'failed', 'cancelled')),
  send_at      TEXT NOT NULL,
  problem      TEXT,
  tries        INTEGER NOT NULL DEFAULT 0,
  next_try_at  TEXT,
  content_json TEXT,
  finished_at  TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS email_deliveries (
  mailing_id   TEXT NOT NULL,
  reader_id    TEXT NOT NULL,
  state        TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'sent', 'failed')),
  tried_at     TEXT,
  -- a supporter: gets the whole essay, where others get its opening
  whole        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (mailing_id, reader_id)
);

-- how many emails left in each month ("2026-12", UTC)
CREATE TABLE IF NOT EXISTS email_usage (
  month        TEXT PRIMARY KEY,
  sent         INTEGER NOT NULL DEFAULT 0
);

-- readers who pay her each month or year through her own Mollie account
-- (lib/support/supporters.ts). The mode keeps Mollie's test payments apart from
-- real ones; the token is the reader's private link to see and cancel it.
CREATE TABLE IF NOT EXISTS supporters (
  id               TEXT PRIMARY KEY,
  -- mollie, or how they paid for her Substack: stripe, apple, gift (lib/support/moved.ts)
  source           TEXT NOT NULL DEFAULT 'mollie',
  mode             TEXT NOT NULL CHECK (mode IN ('live', 'test')),
  email            TEXT NOT NULL,
  amount_cents     INTEGER NOT NULL,
  currency         TEXT NOT NULL DEFAULT 'eur',
  period           TEXT NOT NULL CHECK (period IN ('month', 'year')),
  state            TEXT NOT NULL CHECK (state IN ('pending', 'active', 'cancelled', 'ended')),
  token            TEXT NOT NULL UNIQUE,
  -- for a payment at Stripe its own id, because one customer can have several
  customer_id      TEXT NOT NULL UNIQUE,
  first_payment_id TEXT NOT NULL,
  subscription_id  TEXT,
  started_at       TEXT,
  paid_until       TEXT,
  cancelled_at     TEXT,
  warned_at        TEXT,
  refund_owed      INTEGER NOT NULL DEFAULT 0,
  -- from Substack only: the share it still takes, and when we told them about the move
  fee_percent      REAL NOT NULL DEFAULT 0,
  told_at          TEXT,
  -- asked for essays by email while paying: signed up once the payment is through
  wants_essays     INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
-- a month of reading everything, given to a friend by a supporter (lib/support/months.ts)
CREATE TABLE IF NOT EXISTS friend_months (
  id           TEXT PRIMARY KEY,
  token        TEXT NOT NULL UNIQUE,
  supporter_id TEXT NOT NULL,
  giver        TEXT NOT NULL,
  -- typed by the friend, until they press the button in the email
  asked_email  TEXT,
  secret_hash  TEXT,
  -- theirs while it runs; the fingerprint stays, so nobody has it twice
  email        TEXT,
  address      TEXT,
  started_at   TEXT,
  ends_at      TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE TABLE IF NOT EXISTS support_payments (
  id               TEXT PRIMARY KEY,
  supporter_id     TEXT NOT NULL,
  status           TEXT NOT NULL,
  amount_cents     INTEGER NOT NULL,
  returned_cents   INTEGER NOT NULL DEFAULT 0,
  paid_at          TEXT
);

-- supporters reading in a browser (lib/support/reading.ts). A link goes to
-- their email and works once; it becomes a session, kept as a cookie there.
CREATE TABLE IF NOT EXISTS reading_links (
  token_hash   TEXT PRIMARY KEY,
  email        TEXT NOT NULL,
  slug         TEXT,
  expires_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reading_sessions (
  token_hash   TEXT PRIMARY KEY,
  email        TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);

-- essays waiting for their day and time (lib/schedule.ts); the essay itself is still a draft
CREATE TABLE IF NOT EXISTS article_schedule (
  post_id      TEXT PRIMARY KEY,
  publish_at   TEXT NOT NULL,
  visibility   TEXT NOT NULL CHECK (visibility IN ('public', 'private')),
  email        INTEGER NOT NULL DEFAULT 0,
  -- the rest after the line is for supporters (visibility is 'public' then)
  supporters   INTEGER NOT NULL DEFAULT 0,
  problem      TEXT
);

-- what a podcast episode has beyond its post (lib/podcast.ts); its sound is a media row
CREATE TABLE IF NOT EXISTS episodes (
  post_id      TEXT PRIMARY KEY,
  number       INTEGER NOT NULL UNIQUE,
  -- what podcast apps know it by; never changes, even if her address does
  guid         TEXT NOT NULL UNIQUE,
  seconds      INTEGER NOT NULL DEFAULT 0,
  bytes        INTEGER NOT NULL DEFAULT 0,
  lead         TEXT NOT NULL DEFAULT 'text' CHECK (lead IN ('text', 'picture')),
  -- the line from the episode the post leads with, and when it is said
  quote        TEXT,
  quote_at     INTEGER,
  downloads    INTEGER NOT NULL DEFAULT 0
);

-- replies she keeps to answer in a later episode, and where she answered them
CREATE TABLE IF NOT EXISTS kept_replies (
  object_uri   TEXT PRIMARY KEY,
  kept_at      TEXT NOT NULL,
  answered_in  TEXT,
  answered_at  INTEGER
);

-- what she brought from other services (lib/importing/imports.ts). The file waits
-- beside the database until the import is done; a post belongs to one import,
-- and source + key keep the same essay from arriving twice.
CREATE TABLE IF NOT EXISTS imports (
  id           TEXT PRIMARY KEY,
  source       TEXT NOT NULL,
  state        TEXT NOT NULL CHECK (state IN ('checked', 'running', 'done', 'failed', 'undone')),
  file         TEXT,
  summary_json TEXT NOT NULL,
  options_json TEXT,
  total        INTEGER NOT NULL DEFAULT 0,
  done         INTEGER NOT NULL DEFAULT 0,
  tries        INTEGER NOT NULL DEFAULT 0,
  -- titles of what couldn't be saved at all
  skipped_json TEXT NOT NULL DEFAULT '[]',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  finished_at  TEXT
);
CREATE TABLE IF NOT EXISTS import_items (
  source       TEXT NOT NULL,
  key          TEXT NOT NULL,
  import_id    TEXT NOT NULL,
  post_id      TEXT NOT NULL,
  -- the end of its old address, so /p/{name} still finds it
  old_name     TEXT,
  -- it arrived as a draft: once she publishes it, undoing the import leaves it
  draft        INTEGER NOT NULL DEFAULT 0,
  missed       INTEGER NOT NULL DEFAULT 0,
  lost         INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, key)
);
CREATE INDEX IF NOT EXISTS import_items_post ON import_items(post_id);

-- notes that asked her listeners something, so their replies can be kept too
CREATE TABLE IF NOT EXISTS listener_questions (
  post_id      TEXT PRIMARY KEY
);
`;

// Setting up and migrating is one locked step, up to the COMMIT below: next
// build opens a new database from several processes at once, and two of them
// could both see a column missing and both add it ("duplicate column name").
// A failure stops the start-up, and SQLite undoes the half-done step.
// Tables that live with their feature do the same through setUpTables, below.
// Foreign keys are off meanwhile (that can't be switched inside a transaction),
// so rebuilding posts doesn't take their photos along.
db.exec("PRAGMA foreign_keys = OFF");
db.exec("BEGIN IMMEDIATE");
db.exec(SCHEMA);

// One-time migrations
if (!(db.prepare("PRAGMA table_info(posts)").all() as { name: string }[]).some((c) => c.name === "delivery_state")) {
  db.exec("ALTER TABLE posts ADD COLUMN delivery_state TEXT NOT NULL DEFAULT 'ok'");
}
if (!(db.prepare("PRAGMA table_info(inbox_items)").all() as { name: string }[]).some((c) => c.name === "direct")) {
  db.exec("ALTER TABLE inbox_items ADD COLUMN direct INTEGER NOT NULL DEFAULT 0");
}
{
  const postCols = (db.prepare("PRAGMA table_info(posts)").all() as { name: string }[]).map((c) => c.name);
  const added = ["edited_at", "in_reply_to", "reply_to_actor", "reply_to_handle", "subtitle", "content_html", "slug", "cover_media_id", "language", "pinned_at", "to_group", "to_group_handle", "to_group_private", "rest_html"];
  for (const col of added) {
    if (!postCols.includes(col)) db.exec(`ALTER TABLE posts ADD COLUMN ${col} TEXT`);
  }
  // an article's address (/a/{slug}) is unique; posts without one don't count
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS posts_slug ON posts(slug) WHERE slug IS NOT NULL");
}
// what kind of account she follows: 'Group' marks a group she joined
if (!(db.prepare("PRAGMA table_info(following)").all() as { name: string }[]).some((c) => c.name === "actor_type")) {
  db.exec("ALTER TABLE following ADD COLUMN actor_type TEXT");
}
// a group she joined that only members can read: posts to it go privately
if (!(db.prepare("PRAGMA table_info(following)").all() as { name: string }[]).some((c) => c.name === "group_private")) {
  db.exec("ALTER TABLE following ADD COLUMN group_private INTEGER NOT NULL DEFAULT 0");
}
// when they were last asked whether their account has moved (lib/moves.ts)
if (!(db.prepare("PRAGMA table_info(following)").all() as { name: string }[]).some((c) => c.name === "moved_asked_at")) {
  db.exec("ALTER TABLE following ADD COLUMN moved_asked_at TEXT");
}
if (!(db.prepare("PRAGMA table_info(inbox_items)").all() as { name: string }[]).some((c) => c.name === "actor_avatar")) {
  db.exec("ALTER TABLE inbox_items ADD COLUMN actor_avatar TEXT");
}
{
  // who each follower is, for the Readers list; older rows are filled in lazily
  const cols = (db.prepare("PRAGMA table_info(followers)").all() as { name: string }[]).map((c) => c.name);
  for (const col of ["handle", "name", "avatar"]) {
    if (!cols.includes(col)) db.exec(`ALTER TABLE followers ADD COLUMN ${col} TEXT`);
  }
}

// reviewing new followers became the default. Settings saved
// before then stored "off" only because it was the old default, so turn it
// on once; from here on her own choice stands.
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'migrated_review_followers'").get()) {
  db.prepare("UPDATE settings SET value = '1' WHERE key = 'profile_locked'").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('migrated_review_followers', '1')").run();
}

// "private profile" folded into per-post audience. If it was
// on, keep what it promised: approval on and followers-only by default.
if ((db.prepare("SELECT value FROM settings WHERE key = 'profile_private'").get() as { value: string } | undefined)?.value === "1") {
  db.prepare("INSERT INTO settings (key, value) VALUES ('profile_locked', '1') ON CONFLICT(key) DO UPDATE SET value = '1'").run();
  db.prepare("INSERT INTO settings (key, value) VALUES ('default_audience', 'private') ON CONFLICT(key) DO UPDATE SET value = 'private'").run();
}
db.prepare("DELETE FROM settings WHERE key = 'profile_private'").run();

// media.post_id -> nullable (upload before attach)
const mediaCols = db.prepare("PRAGMA table_info(media)").all() as { name: string; notnull: number }[];
if (mediaCols.find((c) => c.name === "post_id")?.notnull) {
  db.exec("ALTER TABLE media RENAME TO media_v1");
  const createMedia = SCHEMA.slice(SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS media"), SCHEMA.indexOf("CREATE UNIQUE INDEX"));
  db.exec(createMedia);
  db.exec(
    "INSERT INTO media (id, post_id, position, media_type, mime, path, alt_text, created_at) " +
      "SELECT id, post_id, position, media_type, mime, path, alt_text, created_at FROM media_v1",
  );
  db.exec("DROP TABLE media_v1");
}

// a story's look (lib/story-style.ts), as JSON
if (!(db.prepare("PRAGMA table_info(posts)").all() as { name: string }[]).some((c) => c.name === "story_style")) {
  db.exec("ALTER TABLE posts ADD COLUMN story_style TEXT");
}

// set on a post that is hers alone, such as one she had archived on Instagram (lib/archive.ts).
// Such a post has no published_at, which everything open to others asks for.
if (!(db.prepare("PRAGMA table_info(posts)").all() as { name: string }[]).some((c) => c.name === "archived_at")) {
  db.exec("ALTER TABLE posts ADD COLUMN archived_at TEXT");
}
// published from the archive, so never sent to followers (lib/audience.ts)
if (!(db.prepare("PRAGMA table_info(posts)").all() as { name: string }[]).some((c) => c.name === "quiet")) {
  db.exec("ALTER TABLE posts ADD COLUMN quiet INTEGER NOT NULL DEFAULT 0");
}

// the key a post was sent with, so the same one sent again doesn't make a second (createPostAction)
if (!(db.prepare("PRAGMA table_info(posts)").all() as { name: string }[]).some((c) => c.name === "sent_key")) {
  db.exec("ALTER TABLE posts ADD COLUMN sent_key TEXT");
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS posts_sent_key ON posts(sent_key) WHERE sent_key IS NOT NULL");

// readers she brought as a list, and which addresses an old list must not bring back
{
  const cols = (db.prepare("PRAGMA table_info(email_readers)").all() as { name: string }[]).map((c) => c.name);
  // welcome_due: signed up then, and the welcome email hasn't gone out yet (lib/email/welcome.ts)
  // came_from: the page they signed up on, an essay's id or "page" (lib/email/came-from.ts)
  for (const col of ["imported_at", "left_hash", "welcome_due", "came_from"]) {
    if (!cols.includes(col)) db.exec(`ALTER TABLE email_readers ADD COLUMN ${col} TEXT`);
  }
}

// who a message she started is to: until they answer, nothing else knows
{
  const cols = (db.prepare("PRAGMA table_info(direct_sent)").all() as { name: string }[]).map((c) => c.name);
  for (const col of ["to_name", "to_avatar"]) {
    if (!cols.includes(col)) db.exec(`ALTER TABLE direct_sent ADD COLUMN ${col} TEXT`);
  }
}

// Requests: conversations from before it stay in Messages
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'migrated_direct_requests'").get()) {
  db.exec("INSERT OR IGNORE INTO direct_accepted (actor_uri) SELECT DISTINCT actor_uri FROM inbox_items WHERE direct = 1");
  db.prepare("INSERT INTO settings (key, value) VALUES ('migrated_direct_requests', '1')").run();
}

// the look of a story from another Publik
if (!(db.prepare("PRAGMA table_info(remote_stories)").all() as { name: string }[]).some((c) => c.name === "style")) {
  db.exec("ALTER TABLE remote_stories ADD COLUMN style TEXT");
}

// a clip's width and height, so portrait video shows as portrait
{
  const cols = (db.prepare("PRAGMA table_info(media)").all() as { name: string }[]).map((c) => c.name);
  for (const col of ["width", "height"]) {
    if (!cols.includes(col)) db.exec(`ALTER TABLE media ADD COLUMN ${col} INTEGER`);
  }
  // the file name of a photo's print-quality original (lib/photo-original.ts)
  if (!cols.includes("original")) db.exec("ALTER TABLE media ADD COLUMN original TEXT");
  // a photo sent in a direct message (direct_sent.id): it has no post, and is no abandoned upload
  if (!cols.includes("direct_id")) db.exec("ALTER TABLE media ADD COLUMN direct_id TEXT");
}

// feed media re-read with their real types. Posts that
// arrived before this had every attachment stored as a photo, so clips,
// GIFs (sent as mp4) and audio showed as broken pictures; Pleroma-style
// link lists were dropped. The stored copy of each post still has them.
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'migrated_media_types'").get()) {
  const rows = db
    .prepare("SELECT id, kind, media_json, object_json FROM inbox_items WHERE object_json LIKE '%attachment%'")
    .all() as { id: string; kind: string | null; media_json: string | null; object_json: string }[];
  const update = db.prepare("UPDATE inbox_items SET media_json = ?, kind = ? WHERE id = ?");
  for (const row of rows) {
    const media = mediaFromJson(row.object_json);
    const json = media.length > 0 ? JSON.stringify(media) : null;
    // a boost without media of its own keeps what it borrowed from the original
    if (json == null && row.media_json == null) continue;
    const kind = media.length > 0 ? kindForMedia(media, row.kind) : row.kind === "photo" ? "note" : row.kind;
    if (json !== row.media_json || kind !== row.kind) update.run(json, kind, row.id);
  }
  db.prepare("INSERT INTO settings (key, value) VALUES ('migrated_media_types', '1')").run();
}

// essays for supporters: planned ones, and who gets the whole one by email
for (const [table, col] of [["article_schedule", "supporters"], ["email_deliveries", "whole"]]) {
  if (!(db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`);
  }
}

// supporters who came from Substack, who don't pay through Mollie
for (const [col, type] of [["source", "TEXT NOT NULL DEFAULT 'mollie'"], ["currency", "TEXT NOT NULL DEFAULT 'eur'"], ["fee_percent", "REAL NOT NULL DEFAULT 0"], ["told_at", "TEXT"], ["wants_essays", "INTEGER NOT NULL DEFAULT 0"]]) {
  if (!(db.prepare("PRAGMA table_info(supporters)").all() as { name: string }[]).some((c) => c.name === col)) {
    db.exec(`ALTER TABLE supporters ADD COLUMN ${col} ${type}`);
  }
}

// podcast episodes: a new kind of post, and audio files
allowInCheck("posts", "'story')", "'story', 'episode')");
allowInCheck("media", "'video')", "'video', 'audio')");

// audio in posts from other servers used to be left out
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'migrated_audio'").get()) {
  const rows = db
    .prepare("SELECT id, kind, object_json FROM inbox_items WHERE object_json LIKE '%audio/%' AND object_json LIKE '%attachment%'")
    .all() as { id: string; kind: string | null; object_json: string }[];
  const update = db.prepare("UPDATE inbox_items SET media_json = ?, kind = ? WHERE id = ?");
  for (const row of rows) {
    const media = mediaFromJson(row.object_json);
    if (media.some((m) => m.type === "audio")) update.run(JSON.stringify(media), kindForMedia(media, row.kind), row.id);
  }
  db.prepare("INSERT INTO settings (key, value) VALUES ('migrated_audio', '1')").run();
}

// clips from an import were saved without their size, so upright ones sat in wide tiles
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'migrated_video_sizes'").get()) {
  const rows = db.prepare("SELECT id FROM media WHERE media_type = 'video' AND width IS NULL AND path LIKE '/api/media/%'").all() as { id: string }[];
  if (rows.length > 0) {
    let names: string[] = [];
    try {
      names = readdirSync(UPLOAD_DIR);
    } catch {
      // no uploads folder: nothing to measure
    }
    const files = new Map(names.map((name) => [name.slice(0, name.lastIndexOf(".")), name]));
    const update = db.prepare("UPDATE media SET width = ?, height = ? WHERE id = ?");
    for (const { id } of rows) {
      const name = files.get(id);
      const size = name ? videoSize(path.join(UPLOAD_DIR, name)) : null;
      if (size) update.run(size.width, size.height, id);
    }
  }
  db.prepare("INSERT INTO settings (key, value) VALUES ('migrated_video_sizes', '1')").run();
}

// video posts from other Publiks came in without their clip (lib/attachments.ts, ownClip)
if (!db.prepare("SELECT 1 FROM settings WHERE key = 'migrated_publik_videos'").get()) {
  const rows = db
    .prepare("SELECT id, object_json FROM inbox_items WHERE media_json IS NULL AND kind = 'video' AND object_json LIKE '%\"mediaType\":\"video/%'")
    .all() as { id: string; object_json: string }[];
  const update = db.prepare("UPDATE inbox_items SET media_json = ? WHERE id = ?");
  for (const row of rows) {
    const media = mediaFromJson(row.object_json);
    if (media.length > 0) update.run(JSON.stringify(media), row.id);
  }
  db.prepare("INSERT INTO settings (key, value) VALUES ('migrated_publik_videos', '1')").run();
}

// search engines and AI assistants could already show what was posted for
// everyone. Whoever has such posts keeps it that way until they answer (lib/found.ts);
// any other Publik is asked first.
db.exec(`
  INSERT OR IGNORE INTO settings (key, value) SELECT 'found_before', EXISTS (
    SELECT 1 FROM posts WHERE kind != 'story' AND visibility = 'public' AND published_at IS NOT NULL AND to_group IS NULL AND archived_at IS NULL
  )
`);

db.exec("COMMIT");
db.exec("PRAGMA foreign_keys = ON");
db.exec(WAIT);

/**
 * Let a table's CHECK accept one more value. SQLite can't change a CHECK in
 * place, so the table is made again from its own definition, with every
 * column and index it has, and the rows are copied over.
 */
function allowInCheck(table: "posts" | "media", from: string, to: string): void {
  const made = (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) as { sql: string }).sql;
  if (made.includes(to)) return;
  if (!made.includes(from)) throw new Error(`Can't update the ${table} table: its definition isn't the one this version knows`);
  const indexes = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").all(table) as { sql: string }[];
  const columns = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => `"${c.name}"`).join(", ");
  db.exec(made.replace(/^CREATE TABLE\s+\S+/, `CREATE TABLE ${table}_new`).replace(from, to));
  db.exec(`INSERT INTO ${table}_new (${columns}) SELECT ${columns} FROM ${table}`);
  db.exec(`DROP TABLE ${table}`);
  db.exec(`ALTER TABLE ${table}_new RENAME TO ${table}`);
  for (const { sql } of indexes) db.exec(sql);
}

/** All-or-nothing: a post never changes without its media, or the reverse. */
export function transaction<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/**
 * For a feature that keeps its own tables (lib/groups.ts): makes them, and
 * adds what's missing, in one locked step. Never change a table when a file
 * loads without this. next build loads every file in dozens of processes at
 * once, and two of them would add the same column.
 */
export function setUpTables(fn: () => void): void {
  db.exec(WAIT_TO_SET_UP);
  try {
    transaction(fn);
  } finally {
    db.exec(WAIT);
  }
}

export function newId(): string {
  return crypto.randomUUID().slice(0, 8);
}
