/**
 * Private profile (Instagram-style): new posts go to followers only, the
 * website shows visitors just her header and bio, and followers must be
 * approved. Posts keep the audience they were published with
 * (posts.visibility). Turning this on or off never widens or narrows old
 * posts, which other servers already hold anyway.
 */
import { getSetting, setSetting } from "@/lib/settings";

export const PRIVATE_KEY = "profile_private";

export function isPrivate(): boolean {
  return getSetting(PRIVATE_KEY) === "1";
}

export function setPrivate(on: boolean): void {
  setSetting(PRIVATE_KEY, on ? "1" : "0");
}

/** posts.visibility: 'public' or 'private' (= followers only, Mastodon's term). */
export type Visibility = "public" | "private";

export function visibilityForNewPost(): Visibility {
  return isPrivate() ? "private" : "public";
}
