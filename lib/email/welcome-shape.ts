/** Plain values and no server code, so the page where she writes the welcome email can use them too. */
export type Welcome = {
  on: boolean;
  /** also the subject */
  title: string;
  words: string;
  /** over the essays */
  heading: string;
  /** post ids, in the order they're shown */
  essays: string[];
};

export const WELCOME_ESSAYS = 3;
export const WELCOME_MAX = { title: 150, words: 4000, heading: 100 };

const line = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Whatever was stored or sent, as a welcome email that works. */
export function cleanWelcome(raw: unknown): Welcome {
  const w = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    on: w.on === true,
    title: line(w.title, WELCOME_MAX.title) || "Welcome",
    words: typeof w.words === "string" ? w.words.replace(/\r\n?/g, "\n").trim().slice(0, WELCOME_MAX.words) : "",
    heading: line(w.heading, WELCOME_MAX.heading),
    essays: Array.isArray(w.essays) ? [...new Set(w.essays.filter((id): id is string => typeof id === "string"))].slice(0, WELCOME_ESSAYS) : [],
  };
}
