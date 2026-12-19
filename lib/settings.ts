/** Tiny key/value store for per-install state (e.g. "last visited at"). */
import { db } from "@/db/client";

/** The current profile avatar, as a media row id (lib/profile, lib/media). */
export const PROFILE_AVATAR_KEY = "profile_avatar_media_id";

export function getSetting(key: string): string | undefined {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')",
  ).run(key, value);
}
