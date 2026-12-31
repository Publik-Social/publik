/**
 * Emails to an event's guests. The one with the link to someone's page goes
 * at once, because they're waiting for it. The rest (reminders, a new time,
 * her own words) are put in a queue that the clock empties, so a restart or a
 * bad minute at Lettermint loses nothing, and each letter says what's true
 * when it goes.
 */
import { db, newId } from "@/db/client";
import { emailConnected, replyTo } from "@/lib/email/config";
import { sendOne, type OutgoingEmail } from "@/lib/email/lettermint";
import { countSent, leftThisMonth } from "@/lib/email/usage";
import { eventById, isOpen, whenOf, type EventRow } from "@/lib/events/events";
import { guestById, listGuests, placesLeft, reachable, type Guest } from "@/lib/events/guests";
import { stopOneClick, stopPage, stopToken } from "@/lib/events/invite";
import { againLetter, cancelledLetter, changedLetter, confirmLetter, inviteLetter, questionLetter, reminderLetter, roomLetter, wordsLetter } from "@/lib/events/letters";
import { overAt, reminderAt } from "@/lib/events/time";

type Kind = "invite" | "reminder" | "changed" | "cancelled" | "words" | "room";
type Data = { was?: string; place?: boolean; link?: boolean; text?: string };
type Waiting = { id: string; guest_id: string; kind: Kind; data: string; tries: number; created_at: string };

const MINUTE = 60_000;
const DAY = 86_400_000;
/** an email that still hasn't gone after this has missed its moment */
const GIVE_UP_MS = 2 * DAY;
const AT_ONCE = 5;
const PER_ROUND = 200;
/** how long after an event the addresses and messages of its guests are deleted */
export const FORGET_DAYS = 30;

const iso = (at = Date.now()) => new Date(at).toISOString();

/** The email with the link to their page, now. False when it didn't go. */
export async function sendLink(event: EventRow, guest: Guest): Promise<boolean> {
  const letter = guest.confirmed ? againLetter(event, guest) : confirmLetter(event, guest);
  const result = await sendOne({ to: guest.email!, key: `event-link:${newId()}${newId()}`, replyTo: replyTo(), ...letter });
  if (!result.ok) console.error("[events] link not sent:", result.detail);
  else countSent(1);
  return result.ok;
}

/** A question from a visitor, to her own address. */
export async function sendQuestion(event: EventRow, from: { name: string; email: string; text: string }): Promise<boolean> {
  const to = replyTo();
  if (!to) return false;
  const result = await sendOne({ to, key: `event-question:${newId()}${newId()}`, replyTo: from.email, ...questionLetter(event, from) });
  if (result.ok) countSent(1);
  return result.ok;
}

/** Visitors can write to her from the event's page: she has said where replies go. */
export const takesQuestions = (): boolean => emailConnected() && replyTo() != null && leftThisMonth() !== 0;

/** Puts an email to each of them in the queue. */
export function queue(guests: Guest[], kind: Kind, data: Data = {}): number {
  if (!emailConnected()) return 0;
  const add = db.prepare("INSERT INTO event_outbox (id, guest_id, kind, data, next_at, created_at) VALUES (?, ?, ?, ?, ?, ?)");
  for (const g of guests) add.run(newId() + newId(), g.id, kind, JSON.stringify(data), iso(), iso());
  return guests.length;
}

/** A new time or place, to everyone it matters to. On the day before it stands in for the reminder. */
export function tellChange(event: EventRow, data: { was?: string; place?: boolean; link?: boolean }): number {
  const guests = reachable(listGuests(event.id), ["yes", "maybe", "wait"]);
  if (Date.now() >= reminderAt(whenOf(event))) {
    const mark = db.prepare("UPDATE event_guests SET reminded_for = ? WHERE id = ?");
    for (const g of guests) mark.run(event.starts_at, g.id);
  }
  return queue(guests, "changed", data);
}

/** Someone can't come any more, or she made room: the people who asked hear it once. */
export function tellRoom(event: EventRow): void {
  if (!isOpen(event)) return;
  const left = placesLeft(event);
  const waiting = reachable(listGuests(event.id), ["wait"]).filter((g) => !g.room_told_at && (left == null || g.people <= left));
  if (left === 0 || waiting.length === 0) return;
  if (queue(waiting, "room") === 0) return;
  const told = db.prepare("UPDATE event_guests SET room_told_at = ? WHERE id = ?");
  for (const g of waiting) told.run(iso(), g.id);
}

/** Emails about this event that are still on their way. */
export function countWaitingMail(eventId: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM event_outbox o JOIN event_guests g ON g.id = o.guest_id WHERE g.event_id = ?").get(eventId) as { n: number }).n;
}

/** The letter as things stand now, or null when it has no point any more. */
function build(kind: Kind, event: EventRow, guest: Guest, data: Data): Pick<OutgoingEmail, "subject" | "html" | "text" | "headers"> | null {
  if (!guest.email || guest.unreachable) return null;
  if (kind === "invite") {
    const token = stopToken(guest.email);
    if (!guest.invited || !token || !isOpen(event)) return null;
    const headers = { "List-Unsubscribe": `<${stopOneClick(token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    return { ...inviteLetter(event, guest, data, stopPage(token)), headers };
  }
  if (kind === "cancelled") return event.cancelled_at ? cancelledLetter(event, guest) : null;
  if (guest.answer === "no") return null;
  if (kind === "words") return wordsLetter(event, guest, data);
  if (!isOpen(event)) return null;
  if (kind === "reminder") return guest.answer === "yes" ? reminderLetter(event, guest) : null;
  if (kind === "room") return guest.answer === "wait" ? roomLetter(event, guest) : null;
  return changedLetter(event, guest, data);
}

const sending = ((globalThis as { __publikEventMail?: { on: boolean } }).__publikEventMail ??= { on: false });

/** Sends what's in the queue. Called by the clock, and right after she presses Send. */
export async function sendWaiting(): Promise<void> {
  if (sending.on || !emailConnected()) return;
  sending.on = true;
  try {
    const due = db.prepare("SELECT * FROM event_outbox WHERE next_at <= ? ORDER BY created_at LIMIT ?").all(iso(), PER_ROUND) as Waiting[];
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let mail = due.shift(); mail; mail = due.shift()) await sendNext(mail);
      }),
    );
  } finally {
    sending.on = false;
  }
}

async function sendNext(mail: Waiting): Promise<void> {
  const drop = () => db.prepare("DELETE FROM event_outbox WHERE id = ?").run(mail.id);
  const guest = guestById(mail.guest_id);
  const event = guest && eventById(guest.event_id);
  const letter = event ? build(mail.kind, event, guest, JSON.parse(mail.data) as Data) : null;
  if (!letter) return void drop();
  const result = leftThisMonth() === 0 ? ({ ok: false, why: "limit", detail: "no emails left this month" } as const) : await sendOne({ to: guest!.email!, key: `event:${mail.id}`, replyTo: replyTo(), ...letter });
  // "conflict": this very email went before, and the answer got lost
  if (result.ok || result.why === "conflict") {
    if (result.ok) countSent(1);
    return void drop();
  }
  console.error(`[events] ${mail.kind} not sent:`, result.detail);
  if (result.why === "refused" || Date.now() - Date.parse(mail.created_at) > GIVE_UP_MS) {
    // she should see that this person never heard from her
    if (mail.kind === "invite") db.prepare("UPDATE event_guests SET unreachable = 1 WHERE id = ?").run(guest!.id);
    return void drop();
  }
  db.prepare("UPDATE event_outbox SET tries = tries + 1, next_at = ? WHERE id = ?").run(iso(Date.now() + Math.min(60, 2 ** mail.tries) * MINUTE), mail.id);
}

/** The day before, from ten in the morning. Whoever answers after that has only just read all of it. */
function queueReminders(): void {
  const now = Date.now();
  const soon = db.prepare("SELECT * FROM events WHERE cancelled_at IS NULL AND starts_at > ? AND starts_at < ?").all(iso(now), iso(now + 3 * DAY)) as EventRow[];
  const mark = db.prepare("UPDATE event_guests SET reminded_for = ? WHERE id = ?");
  for (const event of soon) {
    const at = reminderAt(whenOf(event));
    if (now < at) continue;
    const guests = reachable(listGuests(event.id), ["yes"]).filter((g) => g.reminded_for !== event.starts_at && Date.parse(g.answered_at) < at);
    queue(guests, "reminder");
    for (const g of guests) mark.run(event.starts_at, g.id);
  }
}

/** A month after an event its guests' addresses and messages go. Answers nobody confirmed go the day after it. */
function forgetGuests(): void {
  const now = Date.now();
  const past = db
    .prepare("SELECT * FROM events e WHERE starts_at < ? AND EXISTS (SELECT 1 FROM event_guests g WHERE g.event_id = e.id AND (g.confirmed = 0 OR g.email IS NOT NULL OR g.message <> ''))")
    .all(iso(now - DAY)) as EventRow[];
  for (const event of past) {
    const over = overAt(whenOf(event));
    if (now - over > DAY) db.prepare("DELETE FROM event_guests WHERE event_id = ? AND confirmed = 0").run(event.id);
    if (now - over > FORGET_DAYS * DAY) db.prepare("UPDATE event_guests SET email = NULL, message = '' WHERE event_id = ?").run(event.id);
  }
}

/** The clock's part (lib/clock). */
export async function runEvents(): Promise<void> {
  if (emailConnected()) queueReminders();
  await sendWaiting();
  forgetGuests();
}
