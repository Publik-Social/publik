/**
 * An event inside something else: the card its link becomes in an essay, in
 * the essay's email and in a group. What is stored is the
 * ordinary link, so feeds, the iPhone app and other people's apps show that.
 * The card holds only what anyone may know; the address and the link to join
 * are never in it.
 */
import { siteHost, siteOrigin } from "@/lib/email/config";
import { eventPath, getEvent, isOver, joinLink, isOnline, openPlace, paperOf, photoOf, spotOf, whenOf, type EventRow } from "@/lib/events/events";
import { guestsGetEmail, placesLeft } from "@/lib/events/guests";
import type { PaperKind } from "@/lib/events/paper";
import { FORGET_DAYS } from "@/lib/events/post";
import type { Spot } from "@/lib/events/spot";
import { day, hours, wall, whenOver, zoneName } from "@/lib/events/time";
import { getProfile } from "@/lib/profile";
import { linesThatAreLinks } from "@/lib/link-lines";

export type Invitation = {
  slug: string;
  href: string;
  title: string;
  /** "Lea invites you", "Cancelled", "This was on 21 January" */
  status: string;
  cancelled: boolean;
  /** people can still answer */
  open: boolean;
  /** "Thursday 21 January"; null once it has been, when the line above says it */
  when: string | null;
  /** "19:00 to 20:00 Stockholm time, online" */
  more: string | null;
  recording: string | null;
  photo: string | null;
  spot: Spot;
  paper: PaperKind | null;
  day: number;
  month: string;
  host: string;
  left: number | null;
  byEmail: boolean;
  forgetDays: number;
};

/** The event of this Publik that an address leads to. */
export function eventAt(url: string): EventRow | null {
  const base = `${siteOrigin()}/events/`;
  return url.startsWith(base) ? getEvent(url.slice(base.length).replace(/[/?#].*$/, "")) : null;
}

export function invitationTo(event: EventRow, now: number): Invitation {
  const host = (getProfile().name || siteHost()).split(/\s+/)[0];
  const over = isOver(event, now);
  const cancelled = event.cancelled_at != null;
  const { day: date, monthName } = wall(event.starts_at, event.zone);
  // lines break between the time and the rest, not inside either
  const whole = (text: string) => text.replaceAll(" ", "\u00A0");
  const zone = joinLink(event) ? ` ${whole(zoneName(event.zone))}` : "";
  return {
    slug: event.slug,
    href: eventPath(event.slug),
    title: event.title,
    status: cancelled ? "Cancelled" : over ? `This was on ${whenOver(event.starts_at, event.zone, now)}` : `${host} invites you`,
    cancelled,
    open: !cancelled && !over,
    when: over && !cancelled ? null : day(event.starts_at, event.zone, now),
    more: over || cancelled ? null : `${whole(hours(whenOf(event)))}${zone},${isOnline(event) ? "\u00A0online" : ` ${openPlace(event)}`}`,
    recording: over && !cancelled ? event.recording || null : null,
    photo: photoOf(event),
    spot: spotOf(event),
    paper: paperOf(event)?.kind ?? null,
    day: date,
    month: monthName,
    host,
    left: placesLeft(event),
    byEmail: guestsGetEmail(),
    forgetDays: FORGET_DAYS,
  };
}

/** An essay's HTML with a place where an event's link stands on its own line, and the events for them (components/essay-body). */
export function withEvents(html: string, now: number): { html: string; events: Record<string, Invitation> } {
  const events: Record<string, Invitation> = {};
  const out = linesThatAreLinks(html, ({ href, words, link }) => {
    const event = /\s/.test(words) ? null : eventAt(href);
    if (!event) return null;
    events[event.slug] = invitationTo(event, now);
    return `<div data-event="${event.slug}">${link}</div>`;
  });
  return { html: out, events };
}
