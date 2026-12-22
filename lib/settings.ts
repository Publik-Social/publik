/** Tiny key/value store for per-install state (e.g. "last visited at"). */
import { db } from "@/db/client";

/** The current profile avatar, as a media row id (lib/profile, lib/media). */
export const PROFILE_AVATAR_KEY = "profile_avatar_media_id";
/** The current profile header image, as a media row id. */
export const PROFILE_HEADER_KEY = "profile_header_media_id";

/** The podcast's cover (lib/podcast), as a media row id. */
export const PODCAST_COVER_KEY = "podcast_cover_media_id";

/** Media rows the profile and the podcast use: never swept, never deleted from under it. */
export function profileMediaIds(): string[] {
  return [getSetting(PROFILE_AVATAR_KEY), getSetting(PROFILE_HEADER_KEY), getSetting(PODCAST_COVER_KEY), ...groupCoverIds()].filter((v): v is string => Boolean(v));
}

/** Group cover photos (lib/groups): same rule. The table may not exist yet. */
function groupCoverIds(): string[] {
  try {
    return (db.prepare("SELECT cover_media_id FROM groups WHERE cover_media_id IS NOT NULL").all() as { cover_media_id: string }[]).map((r) => r.cover_media_id);
  } catch {
    return [];
  }
}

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
