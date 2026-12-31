/** An event worked out for the screen: the same words for the page, the lists, the emails' subject and the previews. */
import type { EventCard } from "@/components/events/parts";
import { eventPath, isOver, openPlace, paperOf, photoOf, spotOf, whenOf, type EventRow } from "@/lib/events/events";
import { placesLeft } from "@/lib/events/guests";
import { dayAndTime, wall } from "@/lib/events/time";

export function eventCard(event: EventRow, now: number, href = eventPath(event.slug)): EventCard {
  const { day, monthName } = wall(event.starts_at, event.zone);
  return {
    href,
    title: event.title,
    when: dayAndTime(whenOf(event), now),
    place: openPlace(event),
    photo: photoOf(event),
    spot: spotOf(event),
    paper: paperOf(event)?.kind ?? null,
    day,
    month: monthName,
    note: event.cancelled_at ? "Cancelled" : !isOver(event, now) && placesLeft(event) === 0 ? "Full" : null,
  };
}

/** Under the title in a link preview: only what anyone may know. */
export const previewLine = (event: EventRow, now: number): string => `${dayAndTime(whenOf(event), now)} · ${openPlace(event)}`;
