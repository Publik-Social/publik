/**
 * Who sees a post (2026-12-20). Each post has its own audience
 * (posts.visibility): everyone, or her followers only. New posts take her
 * default unless she picks otherwise in the composer. Her website shows
 * visitors only public posts; followers-only posts reach her followers'
 * apps. (The old all-or-nothing "private profile" was folded into this.)
 */
import { getSetting, setSetting } from "@/lib/settings";

/** posts.visibility: 'public' or 'private' (= followers only, Mastodon's term). */
export type Visibility = "public" | "private";

/** An essay can also be for supporters: everyone sees its opening, and only they read on. */
export type EssayAudience = Visibility | "supporters";

/** Her default audience for new posts. Unset means followers only. */
export const AUDIENCE_KEY = "default_audience";

/** Who a new post goes to unless she picks otherwise. */
export function defaultVisibility(): Visibility {
  return getSetting(AUDIENCE_KEY) === "public" ? "public" : "private";
}

export function setDefaultVisibility(visibility: Visibility): void {
  setSetting(AUDIENCE_KEY, visibility);
}

/** A form value as a Visibility, or undefined when it is anything else. */
export function parseVisibility(value: unknown): Visibility | undefined {
  return value === "public" || value === "private" ? value : undefined;
}

export function parseEssayAudience(value: unknown): EssayAudience | undefined {
  return value === "supporters" ? value : parseVisibility(value);
}

/** The audience of a post being published now: her choice for this post, else the default. */
export function visibilityForNewPost(requested?: Visibility): Visibility {
  return requested ?? defaultVisibility();
}
