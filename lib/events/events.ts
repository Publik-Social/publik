/**
 * Events: something she hosts at a time and a place, with a page anyone can
 * answer without an account. This file has the events themselves; who is
 * coming is in guests.ts, what they get by email in letters.ts and post.ts.
 *
 * Rules: making an event sends nothing. The
 * address (/events/drawing-evening) never changes, because it's already in
 * people's chats. An event for invited people only has an address nobody can
 * guess and is on no list. The exact address and the link to join are only
 * for people who said yes: never in previews, posts or the open calendar file.
 */
import { randomBytes } from "node:crypto";
import { db, newId, setUpTables } from "@/db/client";
import { slugify } from "@/lib/articles";
import { readPaper, type Paper } from "@/lib/events/paper";
import type { Spot } from "@/lib/events/spot";
import { overAt, type When } from "@/lib/events/time";

setUpTables(() => {
  db.exec(`
CREATE TABLE IF NOT EXISTS events (
  id             TEXT PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  title          TEXT NOT NULL,
  about          TEXT NOT NULL DEFAULT '',
  starts_at      TEXT NOT NULL,
  ends_at        TEXT,
  zone           TEXT NOT NULL,
  -- what everyone sees ("Midsommarkransen, Stockholm"), or the link of an event online
  place          TEXT NOT NULL,
  -- only for people who said yes
  address        TEXT NOT NULL DEFAULT '',
  -- stairs, lift, toilet
  getting_in     TEXT NOT NULL DEFAULT '',
  -- people, not answers; NULL = no limit
  places         INTEGER,
  audience       TEXT NOT NULL DEFAULT 'everyone' CHECK (audience IN ('everyone', 'invited')),
  cover_media_id TEXT,
  cancelled_at   TEXT,
  -- her words when she cancelled it
  cancel_note    TEXT NOT NULL DEFAULT '',
  -- when the time last moved, and what it was
  moved_at       TEXT,
  was_starts_at  TEXT,
  -- counts up with each change, for calendars
  version        INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_events_starts ON events(starts_at);

CREATE TABLE IF NOT EXISTS event_guests (
  id           TEXT PRIMARY KEY,
  event_id     TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  -- the address of their own page: /events/{slug}/{token}
  token        TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  email        TEXT,
  -- with them
  people       INTEGER NOT NULL DEFAULT 1,
  message      TEXT NOT NULL DEFAULT '',
  -- wait: wants to know when there's room
  answer       TEXT NOT NULL CHECK (answer IN ('yes', 'maybe', 'no', 'wait')),
  -- 0 until they press Yes on the page behind the link in the email, or she counts them in
  confirmed    INTEGER NOT NULL DEFAULT 0,
  -- how many have come, ticked off at the door
  here         INTEGER NOT NULL DEFAULT 0,
  -- emails with the link to their page, so nobody can be buried in them
  links_sent   INTEGER NOT NULL DEFAULT 0,
  link_sent_at TEXT,
  -- the start time they were reminded of
  reminded_for TEXT,
  -- told that there's room again
  room_told_at TEXT,
  -- their address doesn't take email
  unreachable  INTEGER NOT NULL DEFAULT 0,
  answered_at  TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_event_guests_event ON event_guests(event_id);

-- emails to guests that are on their way (lib/events/post.ts)
CREATE TABLE IF NOT EXISTS event_outbox (
  id         TEXT PRIMARY KEY,
  guest_id   TEXT NOT NULL REFERENCES event_guests(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  data       TEXT NOT NULL DEFAULT '{}',
  tries      INTEGER NOT NULL DEFAULT 0,
  next_at    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);
  // invited by email, and hasn't answered (lib/events/invite.ts)
  const cols = db.prepare("PRAGMA table_info(event_guests)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "invited")) db.exec("ALTER TABLE event_guests ADD COLUMN invited INTEGER NOT NULL DEFAULT 0");
  // and at a place and online at once: the link to join, only for people who said yes
  const has = db.prepare("PRAGMA table_info(events)").all() as { name: string }[];
  if (!has.some((c) => c.name === "link")) db.exec("ALTER TABLE events ADD COLUMN link TEXT NOT NULL DEFAULT ''");
  // and the part of the photo that shows (lib/events/spot.ts)
  if (!has.some((c) => c.name === "cover_x")) db.exec("ALTER TABLE events ADD COLUMN cover_x REAL NOT NULL DEFAULT 50; ALTER TABLE events ADD COLUMN cover_y REAL NOT NULL DEFAULT 30");
  // the paper picture the cover was made from (lib/events/paper.ts), and what to watch afterwards
  if (!has.some((c) => c.name === "paper")) db.exec("ALTER TABLE events ADD COLUMN paper TEXT; ALTER TABLE events ADD COLUMN recording TEXT NOT NULL DEFAULT ''");
});

export type Audience = "everyone" | "invited";

export type EventRow = {
  id: string;
  slug: string;
  title: string;
  about: string;
  starts_at: string;
  ends_at: string | null;
  zone: string;
  place: string;
  address: string;
  /** joining online, when the place is a real one */
  link: string;
  getting_in: string;
  places: number | null;
  audience: Audience;
  cover_media_id: string | null;
  cover_x: number;
  cover_y: number;
  /** JSON of the paper picture (lib/events/paper.ts), when the cover is one */
  paper: string | null;
  /** a link to it, once it has been */
  recording: string;
  cancelled_at: string | null;
  cancel_note: string;
  moved_at: string | null;
  was_starts_at: string | null;
  version: number;
  created_at: string;
};

export type EventInput = {
  title: string;
  about: string;
  when: When;
  place: string;
  address: string;
  link: string;
  gettingIn: string;
  places: number | null;
  audience: Audience;
  coverId: string | null;
  spot: Spot;
  /** what the cover was drawn from, when it isn't a photo */
  paper: Paper | null;
};

export const TITLE_MAX = 100;

const now = () => new Date().toISOString();

export const whenOf = (e: Pick<EventRow, "starts_at" | "ends_at" | "zone">): When => ({ startsAt: e.starts_at, endsAt: e.ends_at, zone: e.zone });
export const isOver = (e: EventRow, at = Date.now()): boolean => overAt(whenOf(e)) <= at;
/** People can still answer. */
export const isOpen = (e: EventRow, at = Date.now()): boolean => !e.cancelled_at && !isOver(e, at);

/** The place is a link: the event is only online. */
export const isOnline = (e: Pick<EventRow, "place">): boolean => /^https?:\/\//i.test(e.place);
/** What anyone may read about where it is. */
export const openPlace = (e: Pick<EventRow, "place" | "link">): string => (isOnline(e) ? "Online" : e.link ? `${e.place}, or online` : e.place);
/** The link to join, only for people who said yes. Null when nobody can join online. */
export const joinLink = (e: Pick<EventRow, "place" | "link">): string | null => (isOnline(e) ? e.place : e.link || null);

export const eventPath = (slug: string): string => `/events/${slug}`;
export const guestPath = (slug: string, token: string): string => `/events/${slug}/${token}`;
/** The picture for previews and emails; the version makes apps fetch a new one after a change. */
export const coverPath = (e: Pick<EventRow, "slug" | "version">): string => `/events/${e.slug}/cover?v=${e.version}`;
/** The photo itself, for the page. */
export const photoOf = (e: Pick<EventRow, "cover_media_id">): string | null => (e.cover_media_id ? `/api/media/${e.cover_media_id}` : null);
export const spotOf = (e: Pick<EventRow, "cover_x" | "cover_y">): Spot => ({ x: e.cover_x, y: e.cover_y });

export const paperOf = (e: Pick<EventRow, "paper" | "cover_media_id">): Paper | null => (e.cover_media_id ? readPaper(e.paper) : null);

export function getEvent(slug: string): EventRow | null {
  return (db.prepare("SELECT * FROM events WHERE slug = ?").get(slug) as EventRow | undefined) ?? null;
}

export function eventById(id: string): EventRow | null {
  return (db.prepare("SELECT * FROM events WHERE id = ?").get(id) as EventRow | undefined) ?? null;
}

/** Pages that live beside the events. */
const TAKEN = ["new"];

function freeSlug(title: string): string {
  const base = slugify(title) === "article" ? "event" : slugify(title);
  const used = db.prepare("SELECT 1 FROM events WHERE slug = ?");
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!TAKEN.includes(slug) && !used.get(slug)) return slug;
  }
}

export function createEvent(e: EventInput): EventRow {
  const id = newId() + newId();
  const slug = e.audience === "invited" ? `i_${randomBytes(12).toString("base64url")}` : freeSlug(e.title);
  db.prepare(
    `INSERT INTO events (id, slug, title, about, starts_at, ends_at, zone, place, address, link, getting_in, places, audience, cover_media_id, cover_x, cover_y, paper)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, slug, e.title, e.about, e.when.startsAt, e.when.endsAt, e.when.zone, e.place, e.address, e.link, e.gettingIn, e.places, e.audience, e.coverId, e.spot.x, e.spot.y, e.paper && JSON.stringify(e.paper));
  return eventById(id)!;
}

/** `link`: the one to join online, of an event that also has a place */
export type Change = { time: boolean; place: boolean; link: boolean };

/** What guests would have to know about. */
export function changeIn(before: EventRow, e: EventInput): Change {
  return {
    time: before.starts_at !== e.when.startsAt || (before.ends_at ?? null) !== e.when.endsAt,
    place: before.place !== e.place || before.address !== e.address,
    link: before.link !== e.link,
  };
}

/** Saves her changes. The address stays, also when the title or the audience changes. Returns a photo no longer used. */
export function updateEvent(before: EventRow, e: EventInput): string | null {
  const moved = before.starts_at !== e.when.startsAt;
  db.prepare(
    `UPDATE events SET title = ?, about = ?, starts_at = ?, ends_at = ?, zone = ?, place = ?, address = ?, link = ?, getting_in = ?, places = ?, audience = ?, cover_media_id = ?, cover_x = ?, cover_y = ?, paper = ?,
       moved_at = ?, was_starts_at = ?, version = version + 1 WHERE id = ?`,
  ).run(
    e.title,
    e.about,
    e.when.startsAt,
    e.when.endsAt,
    e.when.zone,
    e.place,
    e.address,
    e.link,
    e.gettingIn,
    e.places,
    e.audience,
    e.coverId,
    e.spot.x,
    e.spot.y,
    e.paper && JSON.stringify(e.paper),
    moved ? now() : before.moved_at,
    moved ? before.starts_at : before.was_starts_at,
    before.id,
  );
  return before.cover_media_id && before.cover_media_id !== e.coverId ? before.cover_media_id : null;
}

export function cancelEvent(id: string, note: string): void {
  db.prepare("UPDATE events SET cancelled_at = ?, cancel_note = ?, version = version + 1 WHERE id = ? AND cancelled_at IS NULL").run(now(), note, id);
}

/** What people can watch once it has been; empty takes it away. */
export function setRecording(id: string, link: string): void {
  db.prepare("UPDATE events SET recording = ? WHERE id = ?").run(link, id);
}

/** The event and its guest list go. */
export function deleteEvent(id: string): void {
  db.prepare("DELETE FROM events WHERE id = ?").run(id);
}

/** Soonest first, then what has been, newest first. Visitors never see events for invited people. */
export function listEvents({ visitor = false }: { visitor?: boolean } = {}): { coming: EventRow[]; past: EventRow[] } {
  const all = db.prepare(`SELECT * FROM events ${visitor ? "WHERE audience = 'everyone'" : ""} ORDER BY starts_at`).all() as EventRow[];
  const at = Date.now();
  return { coming: all.filter((e) => !isOver(e, at)), past: all.filter((e) => isOver(e, at)).reverse() };
}

/** Whether her page has an Events tab. A cheap question, asked on every page view. */
export function hasEvents({ visitor = false }: { visitor?: boolean } = {}): boolean {
  return db.prepare(`SELECT 1 FROM events ${visitor ? "WHERE audience = 'everyone'" : ""} LIMIT 1`).get() != null;
}
