/** Saving her profile from a form, on the website or in the app. */
import { db } from "@/db/client";
import { avatarMediaId, BIO_MAX, headerMediaId, NAME_MAX, saveProfile, TAGLINE_MAX } from "@/lib/profile";
import { sendProfileUpdate } from "@/lib/profile-update";

export type ProfileEdit = {
  name: string;
  tagline: string;
  bio: string;
  /** an uploaded picture's id, null to remove it, undefined to keep it */
  avatar?: string | null;
  header?: string | null;
  links: { name: string; value: string }[];
};

/** A new picture has to be an upload that isn't in a post. */
function picture(id: string | null | undefined, current: string | null): { ok: boolean; id?: string | null } {
  if (id === null) return { ok: true, id: null };
  if (!id || id === current) return { ok: true };
  const row = db.prepare("SELECT mime, post_id FROM media WHERE id = ?").get(id) as { mime: string; post_id: string | null } | undefined;
  return row && row.mime.startsWith("image/") && row.post_id == null ? { ok: true, id } : { ok: false };
}

/** Save it and tell her followers' servers (best effort), or say which picture can't be used. */
export async function editProfile(edit: ProfileEdit): Promise<"avatar" | "header" | null> {
  const avatar = picture(edit.avatar, avatarMediaId());
  if (!avatar.ok) return "avatar";
  const header = picture(edit.header, headerMediaId());
  if (!header.ok) return "header";
  saveProfile({
    name: edit.name.trim().slice(0, NAME_MAX),
    tagline: edit.tagline.replace(/\s+/g, " ").trim().slice(0, TAGLINE_MAX),
    bio: edit.bio.trim().slice(0, BIO_MAX),
    mediaId: avatar.id,
    headerId: header.id,
    links: edit.links, // cleaned and capped in lib/profile
  });
  await sendProfileUpdate();
  return null;
}
