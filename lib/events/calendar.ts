/** An event as a calendar file (RFC 5545). `kept`: with the exact address or the link, for someone who said yes. */
import { siteHost, siteOrigin } from "@/lib/email/config";
import { eventPath, isOnline, joinLink, openPlace, type EventRow } from "@/lib/events/events";

const stamp = (at: string) => new Date(at).toISOString().replace(/[-:]|\.\d+/g, "");
const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines hold 75 bytes at most; the rest goes on the next, after a space. */
function fold(line: string): string {
  const out: string[] = [];
  let part = "";
  for (const c of line) {
    if (Buffer.byteLength(part + c) > 74) {
      out.push(part);
      part = " ";
    }
    part += c;
  }
  return [...out, part].join("\r\n");
}

export function calendarFile(event: EventRow, page = eventPath(event.slug), kept = false): string {
  const url = siteOrigin() + page;
  const link = kept ? joinLink(event) : null;
  const where = isOnline(event) ? (link ?? "Online") : [kept && event.address, link ? event.place : openPlace(event)].filter(Boolean).join(", ");
  const about = [event.about, link && !isOnline(event) && `Join online: ${link}`, event.getting_in && `Getting in: ${event.getting_in}`, url].filter(Boolean).join("\n\n");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Publik//Events//EN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${event.id}@${siteHost()}`,
      `SEQUENCE:${event.version}`,
      `DTSTAMP:${stamp(new Date().toISOString())}`,
      `DTSTART:${stamp(event.starts_at)}`,
      ...(event.ends_at ? [`DTEND:${stamp(event.ends_at)}`] : []),
      `SUMMARY:${text(event.title)}`,
      `LOCATION:${text(where)}`,
      `DESCRIPTION:${text(about)}`,
      `URL:${url}`,
      `STATUS:${event.cancelled_at ? "CANCELLED" : "CONFIRMED"}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}

export const calendarResponse = (event: EventRow, page?: string, kept = false): Response =>
  new Response(calendarFile(event, page, kept), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `inline; filename="event.ics"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
