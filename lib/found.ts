/**
 * Being found: three choices about what she
 * posts for everyone, in Settings > Privacy and reading. May search engines
 * show it, may AI assistants use it in answers, and do we ask AI companies not
 * to train on it. The first two are asked at her first post for everyone, with
 * nothing picked; the third is on until she turns it off.
 *
 * All three are requests. Nothing here blocks anyone, and no text may say so.
 * "Search off" is a noindex header, never a rule in robots.txt: a crawler that
 * may not open a page doesn't see that it shouldn't show it either.
 */
import { countOpenAndClosed, hasOpenPost } from "@/lib/posts";
import { getSetting, setSetting } from "@/lib/settings";

const SEARCH = "found_search";
const AI = "found_ai";
const TRAINING = "found_training";
/** "1" when she had posts for everyone before we asked (db/client.ts): until she answers, nothing changes for her */
const BEFORE = "found_before";

/** Her answers; a missing one is a question still open. */
export type Found = { search?: boolean; ai?: boolean };

const answer = (key: string): boolean | undefined => {
  const value = getSetting(key);
  return value === undefined ? undefined : value === "1";
};

export const foundAnswers = (): Found => ({ search: answer(SEARCH), ai: answer(AI) });

export function setFound({ search, ai }: Found): void {
  if (typeof search === "boolean") setSetting(SEARCH, search ? "1" : "0");
  if (typeof ai === "boolean") setSetting(AI, ai ? "1" : "0");
}

export const foundBefore = (): boolean => getSetting(BEFORE) === "1";
export const searchOn = (): boolean => answer(SEARCH) ?? foundBefore();
export const aiOn = (): boolean => answer(AI) ?? foundBefore();
export const trainingRefused = (): boolean => getSetting(TRAINING) !== "0";
export const setTrainingRefused = (on: boolean): void => setSetting(TRAINING, on ? "1" : "0");

const unanswered = ({ search, ai }: Found) => search === undefined || ai === undefined;

/** What the post form asks with her first post for everyone, or null: answered, or she has such posts already. */
export function foundToAsk(): Found | null {
  const answers = foundAnswers();
  return unanswered(answers) && !hasOpenPost() ? answers : null;
}

/** The card in her feed: posts for everyone are out, by whatever way, and she hasn't been asked. */
export function foundCard(): { answers: Found; before: boolean } | null {
  const answers = foundAnswers();
  return unanswered(answers) && hasOpenPost() ? { answers, before: foundBefore() } : null;
}

/** Under the first switch while it's on: what it means right now. */
export function foundNow(): string {
  const { open, closed } = countOpenAndClosed();
  const n = (count: number) => count.toLocaleString("en-GB");
  if (open === 0) return "Right now nothing you’ve posted is for everyone, so your page stays out.";
  const shown = `Right now, ${n(open)} ${open === 1 ? "post" : "posts"} can show up in search.`;
  return closed === 0 ? shown : `${shown} ${n(closed)} ${closed === 1 ? "is for followers, so it stays" : "are for followers, so they stay"} out.`;
}

/**
 * What every answer of this site tells search engines and AI companies. Sent
 * by proxy.ts, whose headers replace a route's own: an uploaded file's
 * X-Robots-Tag is left to lib/serve-file.ts, which knows the post it is in.
 */
export function foundHeaders(pathname: string): Record<string, string> {
  const headers = siteHeaders();
  if (pathname.startsWith("/api/media/")) delete headers["X-Robots-Tag"];
  return headers;
}

/** The same, for a file: one from a post for followers is never for search, whatever she chose. */
export const fileRobots = (open: boolean): string | undefined => (open ? siteHeaders()["X-Robots-Tag"] : "noindex");

function siteHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!searchOn() || !hasOpenPost()) headers["X-Robots-Tag"] = "noindex";
  // Bing has no crawler of its own for AI answers; it reads this from 1 February 2027
  else if (!aiOn()) headers["X-Robots-Tag"] = "Bingbot: ai-grounding:disallow";
  // TDMRep: text and data mining rights reserved (EU copyright directive, article 4)
  if (trainingRefused()) headers["tdm-reservation"] = "1";
  return headers;
}

/**
 * The crawlers, by what their owners say they're for. Checked 2026-12-28;
 * look again with each release:
 * developers.openai.com/api/docs/bots, support.claude.com (article 8896518),
 * docs.perplexity.ai, docs.mistral.ai/robots, developer.amazon.com/amazonbot,
 * developers.facebook.com/docs/sharing/webmasters/web-crawlers,
 * duckduckgo.com (DuckAssistBot), support.apple.com/119829, commoncrawl.org/faq
 */
const ANSWERS = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "DuckAssistBot", "MistralAI-Index", "MistralAI-User", "Amzn-SearchBot", "meta-webindexer"];
/** the first is the shared "no training" signal (draft-kelley-aipref-training-preference-signal), not a crawler */
const TRAINERS = ["__usage_ai-training", "GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot", "meta-externalagent", "Amazonbot", "MistralAI-Training"];

/** Who robots.txt asks to stay away. */
export const askedToStayAway = (): string[] => [...(aiOn() ? [] : ANSWERS), ...(trainingRefused() ? TRAINERS : [])];
