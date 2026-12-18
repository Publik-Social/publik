/**
 * Canonical content store (brief §5): one `posts` table with a `kind`
 * discriminator, `media` rows for photo/video attachments. SQLite in v1 —
 * the DDL is kept portable so managed Postgres is a migration, not a redesign.
 */
import { DatabaseSync } from "node:sqlite";
import { config } from "@/lib/config";

declare global {
  var __publikDb: DatabaseSync | undefined;
}

export const db: DatabaseSync = globalThis.__publikDb ?? new DatabaseSync(config.dbPath);
globalThis.__publikDb = db;

db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS posts (
  id            TEXT PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('note', 'photo', 'article', 'video', 'story')),
  title         TEXT,
  body          TEXT NOT NULL DEFAULT '',
  url           TEXT,
  visibility    TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'unlisted', 'private')),
  published_at  TEXT,
  expires_at    TEXT,
  federated_at  TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS media (
  id          TEXT PRIMARY KEY,
  post_id     TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL DEFAULT 1,
  media_type  TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
  mime        TEXT NOT NULL DEFAULT 'image/*',
  path        TEXT NOT NULL,
  alt_text    TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_post_position ON media(post_id, position);

CREATE TABLE IF NOT EXISTS actor_keys (
  identifier  TEXT NOT NULL,
  idx         INTEGER NOT NULL DEFAULT 0,
  private_jwk TEXT NOT NULL,
  public_jwk  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (identifier, idx)
);

CREATE TABLE IF NOT EXISTS followers (
  follower_uri    TEXT PRIMARY KEY,
  follow_activity TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
`;

db.exec(SCHEMA);

export function newId(): string {
  return crypto.randomUUID().slice(0, 8);
}
