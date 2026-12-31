/**
 * What a group's emails say to members who joined with one, in the group's
 * language like everything else it sends (lib/group-words): whole sentences,
 * written by hand. A new language needs an entry here too; the types say so.
 */
import type { GroupLanguage } from "@/lib/group-words";

export type News = { conversations: number; toYou: number; answers: number };

type MailWords = {
  hi: (name: string) => string;
  /** to someone who asked to join */
  confirm: (group: string, host: string, approve: boolean) => { subject: string; title: string; text: string; button: string; small: string };
  /** to someone who is in, or waits */
  signIn: (group: string) => { subject: string; title: string; text: string; button: string; small: string };
  welcome: (group: string, host: string) => { subject: string; title: string; text: string; button: string; small: string };
  /** "Lea and Omar wrote" */
  wrote: (names: string[]) => string;
  /** "One new conversation, and an answer to you." */
  news: (n: News) => string;
  read: string;
  why: (group: string, host: string) => string;
  change: string;
  home: (group: string, host: string) => string;
  getOwn: string;
};

const joined = (parts: string[], and: string): string => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} ${and} ${parts[parts.length - 1]}`);
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** three names at most: "Lea, Omar and 4 others" */
const few = (names: string[], others: (n: number) => string): string[] => (names.length <= 3 ? names : [...names.slice(0, 2), others(names.length - 2)]);

export const MAIL_WORDS: Record<GroupLanguage, MailWords> = {
  en: {
    hi: (name) => `Hi ${name}!`,
    confirm: (group, host, approve) => ({
      subject: approve ? `Your request to join ${group}` : `Join ${group}`,
      title: "Is this your address?",
      text: approve
        ? `You asked to join ${group} with this address. Open the page below and press the button. Then ${host}, who runs the group, gets your request.`
        : `You asked to join ${group} with this address. Open the page below and press the button, and you’re in.`,
      button: approve ? "Ask to join" : "Join",
      small: "The link works once, for a day. If you didn’t ask, ignore this email. You won’t get another.",
    }),
    signIn: (group) => ({
      subject: `Your link to ${group}`,
      title: "Here’s your link.",
      text: `It signs you in to ${group}. You stay signed in where you open it.`,
      button: "Open the group",
      small: "The link works once, for a day. If you didn’t ask for it, ignore this email.",
    }),
    welcome: (group, host) => ({
      subject: `You’re in ${group}`,
      title: "You’re in.",
      text: `${host} let you in to ${group}. You can read and write on the group’s page. You’ll get an email when there’s something new, at most one a day.`,
      button: "Open the group",
      small: "The button signs you in once, within two weeks, so don’t forward this email. You can always get a new link on the group’s page.",
    }),
    wrote: (names) => `${joined(few(names, (n) => `${n} others`), "and")} wrote`,
    news: ({ conversations, toYou, answers }) => {
      const parts = [
        conversations && (conversations === 1 ? "one new conversation" : `${conversations} new conversations`),
        toYou && (toYou === 1 ? "one answer to you" : `${toYou} answers to you`),
        answers && (toYou ? (answers === 1 ? "one other answer" : `${answers} other answers`) : answers === 1 ? "one new answer" : `${answers} new answers`),
      ].filter((p): p is string => Boolean(p));
      return `${capital(joined(parts, "and"))}.`;
    },
    read: "Read in the group",
    why: (group, host) => `You get this because you’re a member of ${group}, run by ${host}.`,
    change: "Fewer emails, or leave the group",
    home: (group, host) => `${group} lives on ${host}’s Publik.`,
    getOwn: "Get your own",
  },
  sv: {
    hi: (name) => `Hej ${name}!`,
    confirm: (group, host, approve) => ({
      subject: approve ? `Din fråga om att gå med i ${group}` : `Gå med i ${group}`,
      title: "Är det här din adress?",
      text: approve
        ? `Du har bett om att få gå med i ${group} med den här adressen. Öppna sidan nedan och tryck på knappen. Då får ${host}, som håller i gruppen, din fråga.`
        : `Du vill gå med i ${group} med den här adressen. Öppna sidan nedan och tryck på knappen, så är du med.`,
      button: approve ? "Be om att få gå med" : "Gå med",
      small: "Länken fungerar en gång, i ett dygn. Var det inte du? Strunta i mejlet, så får du inga fler.",
    }),
    signIn: (group) => ({
      subject: `Din länk till ${group}`,
      title: "Här är din länk.",
      text: `Den loggar in dig i ${group}. Du förblir inloggad där du öppnar den.`,
      button: "Öppna gruppen",
      small: "Länken fungerar en gång, i ett dygn. Har du inte bett om den kan du strunta i mejlet.",
    }),
    welcome: (group, host) => ({
      subject: `Du är med i ${group}`,
      title: "Du är med.",
      text: `${host} har släppt in dig i ${group}. Du läser och skriver på gruppens sida. När det finns något nytt får du ett mejl, högst ett om dagen.`,
      button: "Öppna gruppen",
      small: "Knappen loggar in dig en gång, inom två veckor, så skicka inte mejlet vidare. Du kan alltid få en ny länk på gruppens sida.",
    }),
    wrote: (names) => `${joined(few(names, (n) => `${n} till`), "och")} har skrivit`,
    news: ({ conversations, toYou, answers }) => {
      const parts = [
        conversations && (conversations === 1 ? "ett nytt samtal" : `${conversations} nya samtal`),
        toYou && (toYou === 1 ? "ett svar till dig" : `${toYou} svar till dig`),
        answers && (toYou ? (answers === 1 ? "ett annat svar" : `${answers} andra svar`) : answers === 1 ? "ett nytt svar" : `${answers} nya svar`),
      ].filter((p): p is string => Boolean(p));
      return `${capital(joined(parts, "och"))}.`;
    },
    read: "Läs i gruppen",
    why: (group, host) => `Du får det här för att du är med i ${group}, som ${host} håller i.`,
    change: "Färre mejl, eller lämna gruppen",
    home: (group, host) => `${group} finns på ${/[sxz]$/i.test(host) ? host : `${host}s`} Publik.`,
    getOwn: "Skaffa en egen",
  },
};
