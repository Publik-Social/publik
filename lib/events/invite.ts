/**
 * Invitations by email: she types in the addresses of people she knows, and
 * each of them gets one email with a page of their own to answer on. No other
 * email follows unless they answer. Whoever wants no more invitations from
 * her says so from the email, and that outlives the event: their address is
 * kept only as a hash, to recognise it when she types it in again.
 *
 * Someone who hasn't answered is a guest with `invited` = 1 and `confirmed` =
 * 0, so they hold no place, get no reminders, and are off the list the day
 * after the event (post.ts).
 */
import { createHash, randomBytes } from "node:crypto";
import { db, setUpTables } from "@/db/client";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { getsEmail } from "@/lib/email/domain";
import { leftThisMonth } from "@/lib/email/usage";
import { isOpen, type EventRow } from "@/lib/events/events";
import { addInvited, NAME_MAX, type Guest } from "@/lib/events/guests";

setUpTables(() => {
  db.exec(`
-- everyone who was ever sent an invitation, without their address
CREATE TABLE IF NOT EXISTS event_invited (
  email_hash TEXT PRIMARY KEY,
  -- the link in the email that says no more
  token      TEXT NOT NULL UNIQUE,
  stopped_at TEXT
);
-- when each invitation was asked for, to keep to a day's number
CREATE TABLE IF NOT EXISTS event_invitations (at TEXT NOT NULL);
`);
});

/** People she knows, not a mailing list. */
export const INVITES_A_DAY = 100;
const DAY = 86_400_000;

const hash = (email: string) => createHash("sha256").update(email).digest("hex");

type Invitee = { name: string; email: string };

/** As people say it: address books also write "Holm, Lea". */
function named(raw: string): string {
  const name = raw.replace(/["\s]+/g, " ").trim();
  const turned = name.match(/^([^,]+), ([^,]+)$/);
  return (turned ? `${turned[2]} ${turned[1]}` : name).slice(0, NAME_MAX);
}

/** "Amina <amina@example.org>, johan@example.org": one on each line, or with commas, as they come out of an address book. */
export function readAddresses(raw: string): { people: Invitee[]; bad: string[] } {
  const people = new Map<string, Invitee>();
  const bad: string[] = [];
  const take = (address: string, name = ""): boolean => {
    const email = cleanEmail(address);
    if (email && !people.has(email)) people.set(email, { email, name: named(name) });
    return email != null;
  };
  // a comma inside quotes belongs to a name: "Holm, Lea" <lea@example.org>
  for (const part of raw.match(/(?:"[^"\n]*"|[^,;\n])+/g) ?? []) {
    const text = part.trim();
    if (!text) continue;
    const both = text.match(/^(.*?)<([^<>]+)>$/);
    if (both ? take(both[2], both[1]) : take(text)) continue;
    // several with only spaces between them
    const words = text.split(/\s+/);
    if (!both && words.length > 1 && words.every((w) => cleanEmail(w))) words.forEach((w) => take(w));
    else bad.push(text.slice(0, 100));
  }
  return { people: [...people.values()], bad };
}

export type Invited =
  | { sent: Guest[]; /** on the list already */ already: string[]; /** asked for no more invitations */ stopped: string[] }
  | { problem: "none" | "off" | "closed" }
  | { problem: "bad"; which: string[] }
  | { problem: "day" | "month"; left: number };

/** Puts them on the list as invited. All of them or none: with something to correct, nobody is added yet. */
export async function invite(event: EventRow, raw: string): Promise<Invited> {
  if (!emailConnected()) return { problem: "off" };
  if (!isOpen(event)) return { problem: "closed" };
  const { people, bad } = readAddresses(raw);
  if (bad.length > 0) return { problem: "bad", which: bad.slice(0, 5) };
  if (people.length === 0) return { problem: "none" };

  const listed = new Set((db.prepare("SELECT email FROM event_guests WHERE event_id = ? AND email IS NOT NULL").all(event.id) as { email: string }[]).map((g) => g.email));
  const known = db.prepare("SELECT stopped_at FROM event_invited WHERE email_hash = ?");
  const already: string[] = [];
  const stopped: string[] = [];
  const fresh = people.filter(({ email }) => {
    if (listed.has(email)) already.push(email);
    else if ((known.get(hash(email)) as { stopped_at: string | null } | undefined)?.stopped_at) stopped.push(email);
    else return true;
    return false;
  });

  db.prepare("DELETE FROM event_invitations WHERE at < ?").run(new Date(Date.now() - DAY).toISOString());
  const today = INVITES_A_DAY - (db.prepare("SELECT COUNT(*) AS n FROM event_invitations").get() as { n: number }).n;
  if (fresh.length > today) return { problem: "day", left: Math.max(0, today) };
  const month = leftThisMonth();
  if (month != null && fresh.length > month) return { problem: "month", left: month };

  // one question for each domain, not for each person
  const domain = (email: string) => email.slice(email.lastIndexOf("@") + 1);
  const domains = [...new Map(fresh.map((p) => [domain(p.email), p.email])).entries()];
  const dead = new Set((await Promise.all(domains.map(async ([d, email]) => ((await getsEmail(email)) ? null : d)))).filter(Boolean));
  const lost = fresh.filter((p) => dead.has(domain(p.email)));
  if (lost.length > 0) return { problem: "bad", which: lost.slice(0, 5).map((p) => p.email) };

  const know = db.prepare("INSERT INTO event_invited (email_hash, token) VALUES (?, ?) ON CONFLICT (email_hash) DO NOTHING");
  const count = db.prepare("INSERT INTO event_invitations (at) VALUES (?)");
  const sent: Guest[] = [];
  for (const p of fresh) {
    // pressed twice while the domains were looked up
    const guest = addInvited(event.id, p);
    if (!guest) continue;
    know.run(hash(p.email), randomBytes(24).toString("base64url"));
    count.run(new Date().toISOString());
    sent.push(guest);
  }
  return { sent, already, stopped };
}

/** The address of "No more invitations" for this person, or null when they've asked for that. */
export function stopToken(email: string): string | null {
  const row = db.prepare("SELECT token, stopped_at FROM event_invited WHERE email_hash = ?").get(hash(email)) as { token: string; stopped_at: string | null } | undefined;
  return row && !row.stopped_at ? row.token : null;
}
export const stopPage = (token: string) => `${siteOrigin()}/email/no-invitations/${token}`;
export const stopOneClick = (token: string) => `${siteOrigin()}/api/email/no-invitations/${token}`;

export function stopInvitations(token: string): boolean {
  return Number(db.prepare("UPDATE event_invited SET stopped_at = COALESCE(stopped_at, ?) WHERE token = ?").run(new Date().toISOString(), token).changes) > 0;
}

/** An invitation bounced or was marked as spam: she can't send that address another. */
export function neverInvite(email: string): void {
  db.prepare("UPDATE event_invited SET stopped_at = COALESCE(stopped_at, ?) WHERE email_hash = ?").run(new Date().toISOString(), hash(email.trim().toLowerCase()));
}
