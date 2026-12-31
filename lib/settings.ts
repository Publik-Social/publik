/** Tiny key/value store for per-install state (e.g. "last visited at"). */
import { db } from "@/db/client";

/** The current profile avatar, as a media row id (lib/profile, lib/media). */
export const PROFILE_AVATAR_KEY = "profile_avatar_media_id";
/** The current profile header image, as a media row id. */
export const PROFILE_HEADER_KEY = "profile_header_media_id";

/** The podcast's cover (lib/podcast), as a media row id. */
export const PODCAST_COVER_KEY = "podcast_cover_media_id";

/** Her own HTML for essay emails (lib/email/saved-design). */
export const EMAIL_HTML_KEY = "email_own_html";

/** Pictures in that HTML, as media row ids. */
const emailPictureIds = () => [...(getSetting(EMAIL_HTML_KEY) ?? "").matchAll(/\/api\/media\/([A-Za-z0-9_-]+)/g)].map((m) => m[1]);

/** Media rows the profile, the podcast and her emails use: never swept, never deleted from under it. */
export function profileMediaIds(): string[] {
  return [...emailPictureIds(), getSetting(PROFILE_AVATAR_KEY), getSetting(PROFILE_HEADER_KEY), getSetting(PODCAST_COVER_KEY), ...groupCoverIds(), ...eventPhotoIds()].filter((v): v is string => Boolean(v));
}

/** Group cover photos (lib/groups): same rule. The table may not exist yet. */
function groupCoverIds(): string[] {
  try {
    return (db.prepare("SELECT cover_media_id FROM groups WHERE cover_media_id IS NOT NULL").all() as { cover_media_id: string }[]).map((r) => r.cover_media_id);
  } catch {
    return [];
  }
}

/** Photos of events (lib/events): same again. */
function eventPhotoIds(): string[] {
  try {
    return (db.prepare("SELECT cover_media_id FROM events WHERE cover_media_id IS NOT NULL").all() as { cover_media_id: string }[]).map((r) => r.cover_media_id);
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
