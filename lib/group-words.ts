/**
 * What a group says in its own name, in the group's language: the weekly
 * issue, "Lea wrote:" on the copies in a members-only group, the note about a
 * post it couldn't share, and the heading above its rules. Members' posts are
 * never translated, and Publik's own buttons and menus aren't in here.
 *
 * Each language is written by hand, whole sentences at a time. A new one
 * needs an entry in WORDS, in MAIL_WORDS (the emails, lib/group-mail-words)
 * and in GROUP_LANGUAGES, for the choice in Manage.
 * No database here: the feed reads WROTE and RULES_LINE to take copies apart.
 */
export type GroupLanguage = "sv" | "en";

/** The choice in Manage, named in their own language. */
export const GROUP_LANGUAGES: [GroupLanguage, string][] = [
  ["en", "English"],
  ["sv", "Svenska"],
];

/** A language groups can speak, or English for any other. */
export function toGroupLanguage(code: unknown): GroupLanguage {
  return GROUP_LANGUAGES.some(([c]) => c === code) ? (code as GroupLanguage) : "en";
}

type Words = {
  /** "Lea wrote:", above a member's words */
  wrote: string;
  rules: string;
  /** a member whose name the group doesn't know */
  someone: string;
  /** a conversation without a title or words */
  aConversation: string;
  readIssue: string;
  /** the opening and closing quotation marks */
  quotes: [string, string];
  /** "No. 12" */
  number: (n: number) => string;
  /** the week that began on this Monday (YYYY-MM-DD), inside a line */
  week: (monday: string) => string;
  /** the issue's name, wherever it stands outside the group */
  title: (group: string, n: number, monday: string) => string;
  /** the issue's first line; `fresh` counts the conversations that began that week */
  cover: (group: string, fresh: number) => string;
  /** who began a conversation, and who answered that week */
  byline: (by: string, repliers: string[], fresh: boolean) => string;
  /** to someone who posted publicly to a members-only group */
  notShared: (group: string) => string;
};

const day = (monday: string, plus = 0): Date => new Date(Date.parse(`${monday}T12:00:00Z`) + plus * 86_400_000);
const date = (d: Date, locale: string): string => d.toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
const list = (names: string[], and: string): string =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;

/** "Leas", but "Lars" and "Alex" stay as they are. */
const genitive = (name: string): string => (/[sxz]$/i.test(name) ? name : `${name}s`);

const WORDS: Record<GroupLanguage, Words> = {
  en: {
    wrote: "wrote:",
    rules: "Rules",
    someone: "Someone",
    aConversation: "A conversation",
    readIssue: "Read the issue",
    quotes: ["“", "”"],
    number: (n) => `No. ${n}`,
    week: (monday) => `week of ${date(day(monday), "en-GB")}`,
    title: (group, n, monday) => `${group}, No. ${n}, ${WORDS.en.week(monday)}`,
    cover: (group, fresh) =>
      fresh === 0
        ? `The week in ${group}: the conversations that kept going.`
        : `${fresh === 1 ? "One new conversation" : `${fresh} new conversations`} in ${group} this week.`,
    byline: (by, repliers, fresh) => {
      if (repliers.length === 0) return fresh ? `Started by ${by}` : `From ${by}`;
      return `${by}${fresh ? " started it" : "’s thread"}; ${list(repliers, "and")} replied`;
    },
    notShared: (group) => `${group} is for members only, so public posts aren't shared there. To post in it, write again and choose "Mentioned people only".`,
  },
  sv: {
    wrote: "skrev:",
    rules: "Regler",
    someone: "Någon",
    aConversation: "Ett samtal",
    readIssue: "Läs numret",
    quotes: ["”", "”"],
    number: (n) => `Nr ${n}`,
    week: (monday) => {
      const [from, to] = [day(monday), day(monday, 6)];
      const start = from.getUTCMonth() === to.getUTCMonth() ? `${from.getUTCDate()}–` : `${date(from, "sv-SE")} – `;
      return `veckan ${start}${date(to, "sv-SE")}`;
    },
    title: (group, n, monday) => `${group}, nr ${n}, ${WORDS.sv.week(monday)}`,
    cover: (group, fresh) =>
      fresh === 0
        ? `Veckan i ${group}: samtalen som fortsatte.`
        : `Veckan i ${group}: ${fresh === 1 ? "ett nytt samtal" : `${fresh} nya samtal`}.`,
    byline: (by, repliers, fresh) => {
      if (repliers.length === 0) return fresh ? `Startat av ${by}` : `Från ${by}`;
      return fresh ? `${by} startade samtalet, ${list(repliers, "och")} svarade` : `${list(repliers, "och")} svarade i ${genitive(by)} tråd`;
    },
    notShared: (group) =>
      `${group} är bara för medlemmar, så offentliga inlägg delas inte där. Skriv inlägget igen och välj ”Privat omnämnande”, så kommer det med i gruppen.`,
  },
};

export function groupWords(language: unknown): Words {
  return WORDS[toGroupLanguage(language)];
}

const every = (word: "wrote" | "rules"): string => GROUP_LANGUAGES.map(([c]) => WORDS[c][word]).join("|");

/** The first line of a members-only group's copy, in any language groups speak; [1] is the writer. */
export const WROTE = new RegExp(`^(.{1,80}?) (?:${every("wrote")})\\s*\\n+`);

/** The line above the rules in a group's description, in any language groups speak. */
export const RULES_LINE = new RegExp(`(^|\\n)\\s*(?:${every("rules")})\\s*\\n`);
