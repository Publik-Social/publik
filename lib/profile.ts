/**
 * Her public identity — the editable profile behind the actor: display name,
 * bio (the actor summary) and an avatar. Stored in the settings KV; the
 * avatar is an uploaded media row (the orphan sweep is told to spare it), so
 * no new storage wiring lands with this. Read by the home profile card and
 * the fediverse Person dispatcher (federation/index.ts); written by
 * updateProfileAction and the /settings form.
 *
 * Defaults mirror the pre-settings identity, so the archive and the
 * fediverse look unchanged until she edits something.
 */
import { db } from "@/db/client";
import { getSetting, setSetting, PROFILE_AVATAR_KEY } from "@/lib/settings";
import { deleteMedia } from "@/lib/media";

export const DEFAULT_NAME = "Anna Loverus";
export const DEFAULT_BIO = "Calm home on my own domain — notes, photos, essays at loverus.se.";

export const NAME_MAX = 80;
export const BIO_MAX = 500;

export type Profile = {
  /** display name; falls back to the pre-settings actor name */
  name: string;
  /** bio / actor summary; falls back to the pre-settings summary */
  bio: string;
  /** avatar URL when set — "/api/media/{id}" for uploads */
  avatarUrl: string | null;
  /** the avatar's mime type when it is a media row (for Image in the actor JSON) */
  avatarMime: string | null;
};

const AVATAR_KEY = PROFILE_AVATAR_KEY;

export function getProfile(): Profile {
  const name = getSetting("profile_name")?.trim() || DEFAULT_NAME;
  const bio = getSetting("profile_bio") ?? DEFAULT_BIO;
  let avatarUrl: string | null = null;
  let avatarMime: string | null = null;
  const avatarId = getSetting(AVATAR_KEY) ?? "";
  if (avatarId) {
    const row = db.prepare("SELECT mime, path FROM media WHERE id = ?").get(avatarId) as
      | { mime: string; path: string }
      | undefined;
    if (row) {
      avatarUrl = row.path;
      avatarMime = row.mime;
    }
  }
  return { name, bio, avatarUrl, avatarMime };
}

/** The profile avatar's media id — the orphan sweep spares it (lib/media). */
export function avatarMediaId(): string | null {
  return getSetting(AVATAR_KEY) || null;
}

/**
 * Save fields; omitted keys are left alone, so the /settings form can send
 * name + bio on every save and only touch the avatar when it changed
 * (mediaId: string = set, null = clear, undefined = keep).
 * A replaced uploaded avatar is deleted here — the key is cleared first,
 * since deleteMedia refuses to remove the live avatar row.
 */
export function saveProfile(fields: { name?: string; bio?: string; mediaId?: string | null }): void {
  const prevId = avatarMediaId();
  if (fields.name !== undefined) setSetting("profile_name", fields.name);
  if (fields.bio !== undefined) setSetting("profile_bio", fields.bio);
  if (fields.mediaId !== undefined) setSetting(AVATAR_KEY, fields.mediaId ?? "");
  if (prevId && fields.mediaId !== undefined && fields.mediaId !== prevId) {
    // deleteMedia refuses the live avatar id; the key is already moved above,
    // and a failed delete is left for the orphan sweep
    try {
      deleteMedia(prevId);
    } catch {}
  }
}
