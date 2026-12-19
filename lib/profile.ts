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
import { getSetting, setSetting, PROFILE_AVATAR_KEY, PROFILE_HEADER_KEY } from "@/lib/settings";
import { deleteMedia } from "@/lib/media";

export const DEFAULT_NAME = "Anna Loverus";
export const DEFAULT_BIO = "Calm home on my own domain — notes, photos, essays at loverus.se.";

export const NAME_MAX = 80;
/** the short line above her name, "Writer · Stockholm" */
export const TAGLINE_MAX = 60;
export const BIO_MAX = 500;
export const FIELDS_MAX = 4;
export const FIELD_NAME_MAX = 40;
export const FIELD_VALUE_MAX = 200;

/** A profile link / fact: "Website · loverus.se", "Pronouns · she/her". */
export type ProfileField = { name: string; value: string };

export type Profile = {
  /** display name; falls back to the pre-settings actor name */
  name: string;
  /** the kicker above her name on her page ("Writer · Stockholm"); empty when unset */
  tagline: string;
  /** bio / actor summary; falls back to the pre-settings summary */
  bio: string;
  /** avatar URL when set — "/api/media/{id}" for uploads */
  avatarUrl: string | null;
  /** the avatar's mime type when it is a media row (for Image in the actor JSON) */
  avatarMime: string | null;
  /** wide header image, when set */
  headerUrl: string | null;
  headerMime: string | null;
  /** up to 4 links / facts, shown on the profile and sent as PropertyValues */
  fields: ProfileField[];
};

function mediaRow(id: string | undefined): { mime: string; path: string } | null {
  if (!id) return null;
  return (db.prepare("SELECT mime, path FROM media WHERE id = ?").get(id) as { mime: string; path: string } | undefined) ?? null;
}

/** Clean, bounded fields: trimmed, both parts required, at most 4. */
export function cleanFields(raw: { name?: unknown; value?: unknown }[]): ProfileField[] {
  return raw
    .map((f) => ({
      name: String(f.name ?? "").trim().slice(0, FIELD_NAME_MAX),
      value: String(f.value ?? "").trim().slice(0, FIELD_VALUE_MAX),
    }))
    .filter((f) => f.name && f.value)
    .slice(0, FIELDS_MAX);
}

function readFields(): ProfileField[] {
  try {
    const parsed = JSON.parse(getSetting("profile_fields") ?? "[]") as unknown;
    return Array.isArray(parsed) ? cleanFields(parsed as { name?: unknown; value?: unknown }[]) : [];
  } catch {
    return [];
  }
}

const AVATAR_KEY = PROFILE_AVATAR_KEY;

export function getProfile(): Profile {
  const name = getSetting("profile_name")?.trim() || DEFAULT_NAME;
  const bio = getSetting("profile_bio") ?? DEFAULT_BIO;
  const tagline = getSetting("profile_tagline")?.trim() ?? "";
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
  const header = mediaRow(getSetting(PROFILE_HEADER_KEY));
  return { name, tagline, bio, avatarUrl, avatarMime, headerUrl: header?.path ?? null, headerMime: header?.mime ?? null, fields: readFields() };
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
/** The profile header's media id (spared by the orphan sweep). */
export function headerMediaId(): string | null {
  return getSetting(PROFILE_HEADER_KEY) || null;
}

export function saveProfile(fields: {
  name?: string;
  tagline?: string;
  bio?: string;
  mediaId?: string | null;
  headerId?: string | null;
  links?: ProfileField[];
}): void {
  if (fields.links !== undefined) setSetting("profile_fields", JSON.stringify(cleanFields(fields.links)));
  const prevHeader = headerMediaId();
  if (fields.headerId !== undefined) setSetting(PROFILE_HEADER_KEY, fields.headerId ?? "");
  if (prevHeader && fields.headerId !== undefined && fields.headerId !== prevHeader) {
    try {
      deleteMedia(prevHeader);
    } catch {}
  }
  const prevId = avatarMediaId();
  if (fields.name !== undefined) setSetting("profile_name", fields.name);
  if (fields.tagline !== undefined) setSetting("profile_tagline", fields.tagline);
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
