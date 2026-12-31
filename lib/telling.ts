/**
 * Telling people elsewhere that she has moved (Invite friends > Make
 * a post): the notes to post, the code on the picture, and two reminders in
 * Activity, a week and a month after she turns them on. She posts everything
 * herself. Publik never signs in anywhere or writes to anyone for her.
 */
import qrcode from "qrcode-generator";
import { getSetting, setSetting } from "@/lib/settings";

const SINCE = "telling_since";
const DONE = "telling_done";

const REMINDERS = [
  { days: 7, title: "Post your picture again", help: "Many people missed it the first time." },
  { days: 30, title: "Show your old followers something new", help: "Share one thing you’ve made here, with your link." },
];

export type Reminder = { step: number; title: string; help: string; at: string };

function planned(): Reminder[] {
  const since = Date.parse(getSetting(SINCE) ?? "");
  if (Number.isNaN(since)) return [];
  return REMINDERS.map(({ days, title, help }, i) => ({ step: i + 1, title, help, at: new Date(since + days * 86_400_000).toISOString() }));
}

const done = () => Number(getSetting(DONE) ?? 0);

/** The dates of both reminders while they're on, or null. */
export function reminderDates(): string[] | null {
  return done() < REMINDERS.length && planned().length > 0 ? planned().map((r) => r.at) : null;
}

export function setReminders(on: boolean): void {
  setSetting(SINCE, on ? new Date().toISOString() : "");
  setSetting(DONE, "0");
}

/** What Activity shows now: one at most, the latest, also when she has been away for both. */
export function reminderDue(): Reminder | null {
  const now = new Date().toISOString();
  return planned().findLast((r) => r.step > done() && r.at <= now) ?? null;
}

export function finishReminder(step: number): void {
  if (step > done() && step <= REMINDERS.length) setSetting(DONE, String(step));
}

/** Ready-made words for a post, the profile text and a message to one friend. Email is only mentioned when people can sign up. */
export function tellingNotes({ site, handle, email }: { site: string; handle: string; email: boolean }) {
  return [
    {
      label: "Post",
      text: `I’m moving to a page of my own. My photos and writing will be at ${site} from now on.\n\n${
        email
          ? `You don’t need a new account. Leave your email at ${site}/follow, or follow ${handle} from Mastodon.`
          : `You can look in whenever you like, no account needed. On Mastodon or an app like it, follow ${handle}.`
      } I’d love to have you along.`,
    },
    { label: "Profile text", text: `I’ve moved to ${site}. Follow me there${email ? " by email or" : ""} from Mastodon.` },
    {
      label: "To a friend",
      text: `Hi! I have a page of my own now: ${site}/follow. ${
        email ? "You can get my essays by email, no account needed." : "You can see what I share there, no account needed."
      } I’d hate to lose touch, so I wanted to tell you myself.`,
    },
  ];
}

/** A QR code as rows of dark and light squares, drawn by components/code-shape. "Q": still readable with a quarter of it gone. */
export function codeFor(text: string): boolean[][] {
  const qr = qrcode(0, "Q");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => qr.isDark(y, x)));
}
