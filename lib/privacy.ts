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

/** Her default audience for new posts. Unset means followers only (2026-12-20). */
export const AUDIENCE_KEY = "default_audience";

/** Who a new post goes to unless she picks otherwise; a private profile is always followers. */
export function defaultVisibility(): Visibility {
  if (isPrivate()) return "private";
  return getSetting(AUDIENCE_KEY) === "public" ? "public" : "private";
}

/** Her own "Public by default" choice, regardless of a private profile (what Settings shows). */
export function publicByDefault(): boolean {
  return getSetting(AUDIENCE_KEY) === "public";
}

export function setDefaultVisibility(visibility: Visibility): void {
  setSetting(AUDIENCE_KEY, visibility);
}

/** A form value as a Visibility, or undefined when it is anything else. */
export function parseVisibility(value: unknown): Visibility | undefined {
  return value === "public" || value === "private" ? value : undefined;
}

/** The audience of a post being published now: her choice for this post, else the default.
 * A private profile overrides any choice: followers only. */
export function visibilityForNewPost(requested?: Visibility): Visibility {
  if (isPrivate()) return "private";
  return requested ?? defaultVisibility();
}
