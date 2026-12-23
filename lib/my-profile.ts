/** Her own profile header data (public page, /profile, Profile pane). */
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isLocked } from "@/lib/follow-requests";
import type { ProfileHeaderProps } from "@/components/profile-header";

export function myProfileHeader(): Omit<ProfileHeaderProps, "action"> {
  const p = getProfile();
  const count = (sql: string) => Number((db.prepare(sql).get() as { n: number }).n);
  const first = db
    .prepare("SELECT MIN(COALESCE(published_at, created_at)) AS t FROM posts WHERE kind != 'story' AND to_group IS NULL AND archived_at IS NULL")
    .get() as { t: string | null };
  return {
    name: p.name,
    handle: config.displayHandle,
    bio: p.bio,
    avatar: p.avatarUrl,
    header: p.headerUrl,
    fields: p.fields,
    // what visitors can actually see: published, non-story posts
    posts: count("SELECT COUNT(*) AS n FROM posts WHERE kind != 'story' AND published_at IS NOT NULL AND to_group IS NULL"),
    following: count("SELECT COUNT(*) AS n FROM following WHERE state = 'accepted'"),
    followers: count("SELECT COUNT(*) AS n FROM followers"),
    joined: first.t,
    locked: isLocked(),
  };
}
