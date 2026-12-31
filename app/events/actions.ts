"use server";

/**
 * Events (lib/events): what visitors and guests press on an event's page, and
 * what she does under Manage. Kept apart from app/actions.ts so events stay
 * one feature in one place.
 */
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/db/client";
import { isAuthed } from "@/lib/auth";
import { cleanEmail } from "@/lib/email/address";
import { emailConnected } from "@/lib/email/config";
import { leftThisMonth } from "@/lib/email/usage";
import {
  cancelEvent,
  changeIn,
  createEvent,
  deleteEvent,
  eventById,
  getEvent,
  isOnline,
  isOver,
  setRecording,
  TITLE_MAX,
  updateEvent,
  type EventInput,
  type EventRow,
} from "@/lib/events/events";
import {
  addPerson,
  answerAsGuest,
  answerEvent,
  changePerson,
  countIn,
  guestById,
  isAnswer,
  listGuests,
  nameOf,
  reachable,
  removePerson,
  setHere,
  type Answer,
  type Answered,
  type AnswerInput,
  type Changed,
  type Guest,
  type PersonInput,
} from "@/lib/events/guests";
import { invite, stopInvitations } from "@/lib/events/invite";
import { queue, sendLink, sendQuestion, sendWaiting, takesQuestions, tellChange, tellRoom } from "@/lib/events/post";
import { isKind, WORDS_MAX } from "@/lib/events/paper";
import { SPOT, type Spot } from "@/lib/events/spot";
import { isZone, whenFrom } from "@/lib/events/time";
import { renewEventCard } from "@/lib/link-cards";
import { clientIp } from "@/lib/login-limit";
import { deleteMedia } from "@/lib/media";
import { mayVisit } from "@/lib/visitor-limit";

/** Emails that were just put in the queue leave once the page has answered. */
const send = () => after(() => sendWaiting());

/* ---- on the event's page: anyone ---- */

export async function answerEventAction(slug: string, input: AnswerInput): Promise<Answered> {
  const event = getEvent(String(slug));
  if (!event || !isAnswer(input?.answer)) return { error: "closed" };
  const answer: AnswerInput = { answer: input.answer, name: String(input.name ?? ""), email: String(input.email ?? ""), people: Number(input.people), message: String(input.message ?? "") };
  const done = await answerEvent(event, answer, clientIp(await headers()), sendLink);
  revalidatePath(`/manage/events/${event.slug}`);
  return done;
}

/** From a guest's own page. The token in its address says who they are. */
export async function guestAnswerAction(slug: string, token: string, input: { answer: Answer; people: number; message?: string; name?: string }): Promise<Changed> {
  const event = getEvent(String(slug));
  if (!event || !isAnswer(input?.answer)) return { error: "gone" };
  const done = answerAsGuest(event, String(token), { answer: input.answer, people: Number(input.people), message: input.message == null ? undefined : String(input.message), name: String(input.name ?? "") });
  if ("ok" in done && done.freed) {
    tellRoom(event);
    send();
  }
  revalidatePath(`/events/${event.slug}`, "layout");
  return done;
}

export async function askHostAction(slug: string, input: { name: string; email: string; text: string }): Promise<"sent" | "name" | "email" | "text" | "wait" | "failed"> {
  const event = getEvent(String(slug));
  if (!event || !takesQuestions()) return "failed";
  const name = String(input?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const email = cleanEmail(String(input?.email ?? ""));
  const text = String(input?.text ?? "").trim().slice(0, 2000);
  if (!name) return "name";
  if (!email) return "email";
  if (!text) return "text";
  if (!mayVisit("event-questions", clientIp(await headers()), { visitor: 3, hour: 20, day: 60 })) return "wait";
  return (await sendQuestion(event, { name, email, text })) ? "sent" : "failed";
}

/** From the link in an invitation. */
export async function noInvitationsAction(token: string): Promise<boolean> {
  return stopInvitations(String(token));
}

/* ---- the host ---- */

async function gate() {
  if (!(await isAuthed())) redirect("/login");
}

export type EventForm = {
  title: string;
  date: string;
  start: string;
  end: string;
  zone: string;
  place: string;
  about: string;
  audience: string;
  address: string;
  link: string;
  places: string;
  gettingIn: string;
  /** the kind of paper picture, or empty: then the picture is a photo or the date */
  paper: string;
  /** what it says */
  paperWords: string;
  /** a picture she just uploaded, the one there was, or none */
  coverId: string | null;
  /** the part of it that shows */
  spot: Spot;
};
export type FormProblem = "title" | "date" | "start" | "past" | "place" | "link" | "join" | "places" | "cover";

const words = (raw: unknown, max: number) => String(raw ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const oneLine = (raw: unknown, max: number) => words(raw, max).replace(/\s+/g, " ");

const percent = (raw: unknown, or: number) => (raw != null && Number.isFinite(Number(raw)) ? Math.min(100, Math.max(0, Math.round(Number(raw) * 10) / 10)) : or);

/** "meet.example.org/abc": a link without its beginning */
const whole = (place: string) => (/^(www\.|[a-z0-9-]+(\.[a-z0-9-]+)+\/)\S+$/i.test(place) ? `https://${place}` : place);

/** `before`: the event as it is, when she's changing it. */
function read(form: EventForm, before?: EventRow): EventInput | { problem: FormProblem } {
  const title = oneLine(form.title, TITLE_MAX);
  if (!title) return { problem: "title" };
  const zone = isZone(String(form.zone)) ? String(form.zone) : (before?.zone ?? "UTC");
  const date = String(form.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { problem: "date" };
  const when = whenFrom(date, String(form.start ?? ""), String(form.end ?? ""), zone);
  if (!when) return { problem: whenFrom(date, "12:00", "", zone) ? "start" : "date" };
  if (when.startsAt !== before?.starts_at && Date.parse(when.endsAt ?? when.startsAt) < Date.now()) return { problem: "past" };
  const place = whole(oneLine(form.place, 300));
  if (!place) return { problem: "place" };
  if (/^https?:/i.test(place) && !URL.canParse(place)) return { problem: "link" };
  const link = isOnline({ place }) ? "" : whole(oneLine(form.link, 300));
  if (link && (!/^https?:\/\//i.test(link) || !URL.canParse(link))) return { problem: "join" };
  const asked = String(form.places ?? "").trim();
  const places = asked ? Number(asked) : null;
  if (places != null && (!Number.isInteger(places) || places < 1 || places > 100_000)) return { problem: "places" };
  const coverId = form.coverId ? String(form.coverId) : null;
  if (coverId && coverId !== before?.cover_media_id) {
    const row = db.prepare("SELECT mime, post_id, direct_id FROM media WHERE id = ?").get(coverId) as { mime: string; post_id: string | null; direct_id: string | null } | undefined;
    if (!row?.mime.startsWith("image/") || row.post_id || row.direct_id) return { problem: "cover" };
  }
  return {
    title,
    about: words(form.about, 5000),
    when,
    place,
    address: isOnline({ place }) ? "" : oneLine(form.address, 300),
    link,
    gettingIn: words(form.gettingIn, 500),
    places,
    audience: form.audience === "invited" ? "invited" : "everyone",
    coverId,
    paper: coverId && isKind(form.paper) ? { kind: form.paper, words: oneLine(form.paperWords, WORDS_MAX) } : null,
    spot: { x: percent(form.spot?.x, SPOT.x), y: percent(form.spot?.y, SPOT.y) },
  };
}

function refresh(slug: string) {
  revalidatePath("/");
  revalidatePath(`/events/${slug}`, "layout");
  revalidatePath("/manage/events", "layout");
}

/** What's said about the event outside its own page keeps up too: the card in her posts. */
const renew = (slug: string) => after(() => renewEventCard(slug));

export async function createEventAction(form: EventForm): Promise<{ problem: FormProblem } | { slug: string }> {
  await gate();
  const input = read(form);
  if ("problem" in input) return input;
  const { slug } = createEvent(input);
  refresh(slug);
  return { slug };
}

/** Who hears about a change, and who has no email and must be told another way. */
export type Telling = { time: boolean; place: boolean; link: boolean; told: string[]; ring: string[] };

const names = (guests: Guest[]) => guests.map(nameOf);
const affected = (guests: Guest[]) => guests.filter((g) => g.confirmed && g.answer !== "no");

/**
 * Saves her changes. When guests would have to know (a new time or place) it
 * first answers with who they are and saves nothing; she says whether to tell.
 */
export async function saveEventAction(id: string, form: EventForm, tell: "ask" | "yes" | "no"): Promise<{ problem: FormProblem } | { ask: Telling } | { slug: string }> {
  await gate();
  const before = eventById(String(id));
  if (!before) redirect("/manage/events");
  const input = read(form, before);
  if ("problem" in input) return input;
  const change = changeIn(before, input);
  const guests = affected(listGuests(before.id));
  if (tell === "ask" && (change.time || change.place || change.link) && !before.cancelled_at && !isOver(before) && guests.length > 0) {
    const told = emailConnected() ? reachable(guests, ["yes", "maybe", "wait"]) : [];
    return { ask: { ...change, told: names(told), ring: names(guests.filter((g) => !told.includes(g))) } };
  }
  const unused = updateEvent(before, input);
  if (unused) deleteMedia(unused);
  const event = eventById(before.id)!;
  if (tell === "yes") tellChange(event, { ...(before.starts_at !== event.starts_at && { was: before.starts_at }), place: change.place, link: change.link });
  tellRoom(event);
  send();
  renew(event.slug);
  refresh(event.slug);
  return { slug: event.slug };
}

/** The event of a page she's on; back to the list when it's gone. */
async function own(id: string): Promise<EventRow> {
  await gate();
  const event = eventById(String(id));
  if (!event) redirect("/manage/events");
  return event;
}

/** A guest on that event's list. */
function ownGuest(event: EventRow, guestId: string): Guest | null {
  const guest = guestById(String(guestId));
  return guest?.event_id === event.id ? guest : null;
}

export async function cancelEventAction(id: string, note: string): Promise<void> {
  const event = await own(id);
  if (event.cancelled_at) return;
  cancelEvent(event.id, words(note, 1000));
  // nothing else is worth saying now
  db.prepare("DELETE FROM event_outbox WHERE guest_id IN (SELECT id FROM event_guests WHERE event_id = ?)").run(event.id);
  queue(reachable(listGuests(event.id), ["yes", "maybe", "wait"]), "cancelled");
  send();
  renew(event.slug);
  refresh(event.slug);
}

/** The link to what was recorded, for the event's page and wherever its card stands. Empty takes it away. */
export async function setRecordingAction(id: string, link: string): Promise<"link" | null> {
  const event = await own(id);
  const url = whole(oneLine(link, 500));
  if (url && (!/^https?:\/\//i.test(url) || !URL.canParse(url))) return "link";
  setRecording(event.id, url);
  refresh(event.slug);
  return null;
}

export async function deleteEventAction(id: string): Promise<void> {
  const event = await own(id);
  deleteEvent(event.id);
  if (event.cover_media_id) deleteMedia(event.cover_media_id);
  renew(event.slug);
  refresh(event.slug);
  redirect("/manage/events");
}

export async function addPersonAction(id: string, input: PersonInput): Promise<"name" | "email" | null> {
  const event = await own(id);
  const problem = addPerson(event, {
    name: String(input?.name ?? ""),
    email: String(input?.email ?? ""),
    people: Number(input?.people),
    answer: isAnswer(input?.answer) ? input.answer : "yes",
    here: input?.here === true,
  });
  refresh(event.slug);
  return problem;
}

export async function changePersonAction(id: string, guestId: string, input: { answer: Answer; people: number }): Promise<void> {
  const event = await own(id);
  if (!ownGuest(event, guestId) || !isAnswer(input?.answer)) return;
  changePerson(guestId, { answer: input.answer, people: Number(input.people) });
  tellRoom(event);
  send();
  refresh(event.slug);
}

export async function removePersonAction(id: string, guestId: string): Promise<void> {
  const event = await own(id);
  if (!ownGuest(event, guestId)) return;
  removePerson(guestId);
  tellRoom(event);
  send();
  refresh(event.slug);
}

export async function countInAction(id: string, guestId: string): Promise<void> {
  const event = await own(id);
  if (ownGuest(event, guestId)) countIn(guestId);
  refresh(event.slug);
}

export async function hereAction(id: string, guestId: string, here: number): Promise<void> {
  const event = await own(id);
  if (ownGuest(event, guestId)) setHere(guestId, Number(here));
  revalidatePath(`/manage/events/${event.slug}`, "layout");
}

export type InviteResult = { sent: number; already: string[]; stopped: string[] } | Exclude<Awaited<ReturnType<typeof invite>>, { sent: Guest[] }>;

/** An invitation by email to each address she typed in, with a line of her own if she wrote one. */
export async function inviteAction(id: string, input: { to: string; text: string }): Promise<InviteResult> {
  const event = await own(id);
  const done = await invite(event, String(input?.to ?? "").slice(0, 20_000));
  if ("problem" in done) return done;
  queue(done.sent, "invite", { text: words(input?.text, 1000) });
  send();
  refresh(event.slug);
  return { ...done, sent: done.sent.length };
}

/** Her own words to everyone who is coming, and the maybes if she wants. */
export async function writeToGuestsAction(id: string, input: { text: string; maybes: boolean }): Promise<{ sent: number } | { problem: "text" | "nobody" | "off" } | { problem: "limit"; left: number }> {
  const event = await own(id);
  const text = words(input?.text, 3000);
  if (!text) return { problem: "text" };
  if (!emailConnected()) return { problem: "off" };
  const guests = reachable(listGuests(event.id), input.maybes === true ? ["yes", "maybe"] : ["yes"]);
  if (guests.length === 0) return { problem: "nobody" };
  const left = leftThisMonth();
  if (left != null && left < guests.length) return { problem: "limit", left };
  queue(guests, "words", { text });
  send();
  return { sent: guests.length };
}
