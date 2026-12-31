/** What a reader writes to introduce the writer (lib/introductions). Browser safe. */
export type IntroInput = { words: string; essay?: string; name?: string; about?: string; url?: string; email?: string; mayMeet?: boolean; /** a small JPEG as a data URL */ picture?: string | null };
export type IntroAnswer = "check" | "waiting" | "words" | "name" | "link" | "picture" | "address" | "nomail" | "wait" | "closed" | "failed";
export type Introduction = {
  id: string;
  name: string;
  about: string;
  url: string | null;
  words: string;
  /** they gave a picture of themselves: /r/ID/face */
  face: boolean;
  state: "unconfirmed" | "waiting" | "shown";
  may_meet: boolean;
  at: string;
  /** empty wherever anyone but the writer sees it */
  email: string;
  essay: { title: string; slug: string; subtitle: string | null; cover: string | null } | null;
};
export const INTRO_MAX = { words: 600, about: 100, url: 300, name: 60 };
