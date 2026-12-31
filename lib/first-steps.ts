/**
 * The first days: three things a new
 * Publik can start with, in the feed under the post form. Each one leaves when
 * it's done, and she can hide them all. Only for a Publik set up from now on:
 * people who have been here a while never see it.
 */
import { listBlogs } from "@/lib/blogs";
import { nothingPosted } from "@/lib/first-post";
import { pastImports, runningImport } from "@/lib/importing/imports";
import { getSetting, setSetting } from "@/lib/settings";
import { listFollowing } from "@/lib/social";

/** "on" from setup until she hides it */
const STEPS_KEY = "first_steps";
/** who FOLLOW_ON_SETUP followed for her, as a JSON list of full usernames */
const GIVEN_KEY = "first_follows";
const TOLD_KEY = "first_told";

/** Right after setup. Someone who brought their posts in a download isn't new here. */
export const startFirstSteps = (): void => {
  if (nothingPosted()) setSetting(STEPS_KEY, "on");
};
export const hideFirstSteps = (): void => setSetting(STEPS_KEY, "off");
/** She has been to Tell your people. */
export const seenTelling = (): void => {
  if (getSetting(STEPS_KEY) === "on") setSetting(TOLD_KEY, "1");
};
export const rememberGivenFollows = (handles: string[]): void => setSetting(GIVEN_KEY, JSON.stringify(handles.map((h) => `@${h.replace(/^@/, "").toLowerCase()}`)));

export type FirstSteps = {
  people: boolean;
  import: boolean;
  tell: boolean;
  /** names of the people she was given to start with, while they're the only ones she follows */
  given: string[];
};

/** What's left to start with. Null when it's hidden or all done. */
export function firstSteps(): FirstSteps | null {
  if (getSetting(STEPS_KEY) !== "on") return null;
  const given = new Set((JSON.parse(getSetting(GIVEN_KEY) ?? "[]") as string[]).map((h) => h.toLowerCase()));
  const following = listFollowing();
  const own = following.filter((p) => !given.has((p.handle ?? "").toLowerCase()));
  const steps = {
    people: own.length + listBlogs().length === 0,
    import: pastImports().length === 0 && !runningImport(),
    tell: getSetting(TOLD_KEY) !== "1",
  };
  if (!steps.people && !steps.import && !steps.tell) return null;
  return { ...steps, given: steps.people ? following.map((p) => p.name || p.handle || "").filter(Boolean) : [] };
}
