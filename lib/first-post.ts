/**
 * The first post. A new Publik has no followers, and
 * new posts go to followers only, so a first post reached nobody. Until
 * something is posted the post form offers a few beginnings, and the first
 * time it asks who can see it; the answer becomes her default.
 */
import { db } from "@/db/client";
import { foundToAsk, type Found } from "@/lib/found";
import { firstPostAt } from "@/lib/posts";
import { AUDIENCE_KEY, setDefaultVisibility, type Visibility } from "@/lib/privacy";
import { getSetting } from "@/lib/settings";

/** Nothing out yet. Stories, replies, drafts and archived imports don't count: her page is still empty. */
export const nothingPosted = (): boolean => firstPostAt() === null;

const hasFollowers = () => db.prepare("SELECT 1 FROM followers LIMIT 1").get() !== undefined;

/** What the post form needs to know, on the home page and in the composer. */
export type FirstPost = {
  /** show the beginnings */
  empty: boolean;
  /** ask who can see it: nobody follows her, and she hasn't chosen in Settings */
  ask: boolean;
  /** ask who can help people find it, with her first post for everyone: her answers so far. Null when there is nothing to ask */
  found: Found | null;
};

export function firstPost(): FirstPost {
  const empty = nothingPosted();
  return { empty, ask: empty && !getSetting(AUDIENCE_KEY) && !hasFollowers(), found: foundToAsk() };
}

/** Her answer, kept for the posts after it. Only while the question is being asked, whatever the form says. */
export function rememberFirstAudience(visibility: Visibility | undefined): void {
  if (visibility && firstPost().ask) setDefaultVisibility(visibility);
}

export type FirstPostOut = { id: string; public: boolean; followed: boolean };

/** The post she just wrote, for the card above it. Null for any other id: the address can be typed. */
export function firstPostOut(id: string | undefined): FirstPostOut | null {
  if (!id) return null;
  const row = db.prepare("SELECT id, visibility FROM posts WHERE id = ? AND published_at IS NOT NULL").get(id) as { id: string; visibility: string } | undefined;
  return row ? { id: row.id, public: row.visibility === "public", followed: hasFollowers() } : null;
}
