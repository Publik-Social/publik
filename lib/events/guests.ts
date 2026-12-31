/**
 * Who is coming to an event.
 *
 * Someone who answers on the event's page types a name and an address, and
 * then presses Yes on the page behind the link sent to it, so nobody can put
 * someone else on a list. Opening that link saves nothing: mail scanners open
 * links too. Until then the answer holds no place, but the host sees it and
 * can count the person in. The page never says that an address is already on
 * the list. On a Publik that can't send email the answer counts at once.
 */
import { randomBytes } from "node:crypto";
import { db, newId } from "@/db/client";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected } from "@/lib/email/config";
import { getsEmail } from "@/lib/email/domain";
import { leftThisMonth } from "@/lib/email/usage";
import { guestPath, isOpen, type EventRow } from "@/lib/events/events";
import { mayVisit } from "@/lib/visitor-limit";

export type Answer = "yes" | "maybe" | "no" | "wait";
export type Guest = {
  id: string;
  event_id: string;
  token: string;
  name: string;
  email: string | null;
  people: number;
  message: string;
  answer: Answer;
  confirmed: number;
  here: number;
  links_sent: number;
  link_sent_at: string | null;
  reminded_for: string | null;
  room_told_at: string | null;
  unreachable: number;
  /** 1: she invited them by email and they haven't answered. `answer` means nothing until they do */
  invited: number;
  answered_at: string;
  created_at: string;
};

export const NAME_MAX = 80;
export const MESSAGE_MAX = 500;
/** one answer is for a family or a car full, not a coach */
export const PEOPLE_MAX = 20;

/* enough to stop a bot from filling a list or sending strangers email */
const LIMITS = { visitor: 12, hour: 150, day: 600 };
/** emails with a link to their page that one address gets in a day, and the shortest wait between two */
const LINKS_A_DAY = 4;
const LINK_WAIT_MS = 25_000;
const DAY = 86_400_000;

const now = () => new Date().toISOString();
const newToken = () => randomBytes(24).toString("base64url");
const clean = (raw: unknown, max: number) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanMessage = (raw: unknown) => String(raw ?? "").replace(/\r\n?/g, "\n").trim().slice(0, MESSAGE_MAX);
export const cleanPeople = (raw: unknown): number => Math.min(PEOPLE_MAX, Math.max(1, Math.floor(Number(raw)) || 1));
export const isAnswer = (raw: unknown): raw is Answer => raw === "yes" || raw === "maybe" || raw === "no" || raw === "wait";

/** Guests get their link by email. Otherwise their answer counts at once and they see their page straight away. */
export const guestsGetEmail = (): boolean => emailConnected() && leftThisMonth() !== 0;

/* ---- how many ---- */

/** People coming, counting everyone they bring. */
export function countComing(eventId: string): number {
  return (db.prepare("SELECT COALESCE(SUM(people), 0) AS n FROM event_guests WHERE event_id = ? AND answer = 'yes' AND confirmed = 1").get(eventId) as { n: number }).n;
}

/** Places left, or null without a limit. `but`: a guest whose own places don't count. */
export function placesLeft(event: EventRow, but?: Guest): number | null {
  if (event.places == null) return null;
  const own = but && but.answer === "yes" && but.confirmed ? but.people : 0;
  return Math.max(0, event.places - countComing(event.id) + own);
}

/* ---- finding them ---- */

export function listGuests(eventId: string): Guest[] {
  return db.prepare("SELECT * FROM event_guests WHERE event_id = ? ORDER BY name COLLATE NOCASE, created_at").all(eventId) as Guest[];
}

export function guestById(id: string): Guest | null {
  return (db.prepare("SELECT * FROM event_guests WHERE id = ?").get(id) as Guest | undefined) ?? null;
}

/** The guest whose page this is, and only at its own event. */
export function guestByToken(event: EventRow, token: string): Guest | null {
  return (db.prepare("SELECT * FROM event_guests WHERE event_id = ? AND token = ?").get(event.id, token) as Guest | undefined) ?? null;
}

/** People an email about the event would go to. */
export const reachable = (guests: Guest[], answers: Answer[]): Guest[] => guests.filter((g) => g.confirmed === 1 && g.email && !g.unreachable && answers.includes(g.answer));

/** What the host sees: some people were invited by address only. */
export const nameOf = (g: Guest): string => g.name || g.email || "Guest";

/* ---- answering ---- */

export type AnswerInput = { answer: Answer; name: string; email: string; people: number; message: string };
export type Answered =
  /** the email is on its way, or would be: also said when the address is on the list already */
  | { ok: "sent" }
  /** saved, and this is their page */
  | { ok: "page"; href: string }
  /** the host knows they can't come */
  | { ok: "told" }
  /** saved, but the email didn't go: the host can count them in */
  | { ok: "unsent" }
  | { error: "closed" | "name" | "email" | "nomail" | "wait" | "full" }
  | { error: "few"; left: number };

type SendLink = (event: EventRow, guest: Guest) => Promise<boolean>;

/** From the event's own page. */
export async function answerEvent(event: EventRow, input: AnswerInput, ip: string, sendLink: SendLink): Promise<Answered> {
  if (!isOpen(event)) return { error: "closed" };
  const name = clean(input.name, NAME_MAX);
  if (!name) return { error: "name" };
  const { answer } = input;
  const message = cleanMessage(input.message);
  const people = answer === "yes" || answer === "wait" ? cleanPeople(input.people) : 1;

  if (answer === "no") {
    if (!mayVisit("events", ip, LIMITS)) return { error: "wait" };
    add(event.id, { name, email: null, people, message, answer, confirmed: 1 });
    return { ok: "told" };
  }

  const byEmail = guestsGetEmail();
  const email = cleanEmail(input.email);
  if (!email && (byEmail || input.email.trim())) return { error: "email" };
  const problem = answer === "yes" ? roomFor(event, people) : null;
  if (problem) return problem;
  if (!mayVisit("events", ip, LIMITS)) return { error: "wait" };

  if (!byEmail) {
    const guest = add(event.id, { name, email, people, message, answer, confirmed: 1 });
    return { ok: "page", href: guestPath(event.slug, guest.token) };
  }
  // asked before looking the list up, so the wait says nothing about who is on it
  if (!(await getsEmail(email!))) return { error: "nomail" };

  let guest = db.prepare("SELECT * FROM event_guests WHERE event_id = ? AND email = ? ORDER BY confirmed DESC LIMIT 1").get(event.id, email) as Guest | undefined;
  if (guest?.confirmed) {
    // whoever typed this may not be them: what they answered stays, and the email opens it
  } else if (guest) {
    db.prepare("UPDATE event_guests SET name = ?, people = ?, message = ?, answer = ?, answered_at = ?, invited = 0 WHERE id = ?").run(name, people, message, answer, now(), guest.id);
    guest = guestById(guest.id)!;
  } else {
    guest = add(event.id, { name, email, people, message, answer, confirmed: 0 });
  }
  if (guest.unreachable || !mayGetLink(guest)) return { ok: "sent" };
  const fresh = !guest.link_sent_at || Date.now() - Date.parse(guest.link_sent_at) > DAY;
  db.prepare("UPDATE event_guests SET links_sent = ?, link_sent_at = ? WHERE id = ?").run(fresh ? 1 : guest.links_sent + 1, now(), guest.id);
  if (await sendLink(event, guest)) return { ok: "sent" };
  db.prepare("UPDATE event_guests SET links_sent = ?, link_sent_at = ? WHERE id = ?").run(guest.links_sent, guest.link_sent_at, guest.id);
  return { ok: "unsent" };
}

function mayGetLink(g: Guest): boolean {
  if (!g.link_sent_at) return true;
  const since = Date.now() - Date.parse(g.link_sent_at);
  return since > DAY || (since > LINK_WAIT_MS && g.links_sent < LINKS_A_DAY);
}

function roomFor(event: EventRow, people: number, but?: Guest): { error: "full" } | { error: "few"; left: number } | null {
  const left = placesLeft(event, but);
  if (left == null || people <= left) return null;
  return left === 0 ? { error: "full" } : { error: "few", left };
}

/** Someone she invites by email, or null when that address is on the list by now. */
export function addInvited(eventId: string, who: { name: string; email: string }): Guest | null {
  if (db.prepare("SELECT 1 FROM event_guests WHERE event_id = ? AND email = ?").get(eventId, who.email)) return null;
  const guest = add(eventId, { ...who, people: 1, message: "", answer: "maybe", confirmed: 0 });
  db.prepare("UPDATE event_guests SET invited = 1 WHERE id = ?").run(guest.id);
  return guestById(guest.id);
}

type NewGuest = { name: string; email: string | null; people: number; message: string; answer: Answer; confirmed: 0 | 1; here?: number };

function add(eventId: string, g: NewGuest): Guest {
  const id = newId() + newId();
  db.prepare("INSERT INTO event_guests (id, event_id, token, name, email, people, message, answer, confirmed, here, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    id,
    eventId,
    newToken(),
    g.name,
    g.email,
    g.people,
    g.message,
    g.answer,
    g.confirmed,
    g.here ?? 0,
    now(),
  );
  return guestById(id)!;
}

export type Changed = { ok: true; freed: boolean } | { error: "closed" | "gone" | "full" | "name" } | { error: "few"; left: number };

/** From their own page: the Yes that confirms, or a changed answer. `freed`: there may be room for someone who waits. */
export function answerAsGuest(event: EventRow, token: string, input: { answer: Answer; people: number; message?: string; name?: string }): Changed {
  const guest = guestByToken(event, token);
  if (!guest) return { error: "gone" };
  if (!isOpen(event)) return { error: "closed" };
  // she typed in only an address
  const name = guest.name || clean(input.name, NAME_MAX);
  if (!name) return { error: "name" };
  const people = input.answer === "yes" || input.answer === "wait" ? cleanPeople(input.people) : 1;
  if (input.answer === "yes") {
    const problem = roomFor(event, people, guest);
    if (problem) return problem;
  }
  const had = guest.answer === "yes" && guest.confirmed ? guest.people : 0;
  db.prepare("UPDATE event_guests SET name = ?, answer = ?, people = ?, message = ?, confirmed = 1, invited = 0, answered_at = ?, room_told_at = NULL WHERE id = ?").run(
    name,
    input.answer,
    people,
    input.message == null ? guest.message : cleanMessage(input.message),
    now(),
    guest.id,
  );
  return { ok: true, freed: had > (input.answer === "yes" ? people : 0) };
}

/* ---- the host ---- */

export type PersonInput = { name: string; email: string; people: number; answer: Answer; here?: boolean };

/** Someone who answered by text message or came along at the door. She may go past the number of places. */
export function addPerson(event: EventRow, input: PersonInput): "name" | "email" | null {
  const name = clean(input.name, NAME_MAX);
  if (!name) return "name";
  const email = cleanEmail(input.email);
  if (!email && input.email.trim()) return "email";
  const people = cleanPeople(input.people);
  add(event.id, { name, email, people, message: "", answer: input.answer, confirmed: 1, here: input.here ? people : 0 });
  return null;
}

export function changePerson(id: string, input: { answer: Answer; people: number }): void {
  const people = cleanPeople(input.people);
  db.prepare("UPDATE event_guests SET answer = ?, people = ?, here = MIN(here, ?), confirmed = 1, invited = 0 WHERE id = ?").run(input.answer, people, people, id);
}

export function removePerson(id: string): void {
  db.prepare("DELETE FROM event_guests WHERE id = ?").run(id);
}

/** She vouches for someone who hasn't pressed Yes. */
export function countIn(id: string): void {
  db.prepare("UPDATE event_guests SET confirmed = 1 WHERE id = ?").run(id);
}

export function setHere(id: string, here: number): void {
  db.prepare("UPDATE event_guests SET here = MAX(0, MIN(people, ?)) WHERE id = ?").run(Math.floor(here) || 0, id);
}

/** Lettermint says this address bounced or marked an email as spam: no more emails to it. */
export function guestUnreachable(email: string): void {
  db.prepare("UPDATE event_guests SET unreachable = 1 WHERE email = ?").run(email.trim().toLowerCase());
}
