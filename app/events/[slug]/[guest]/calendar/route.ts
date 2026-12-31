import { calendarResponse } from "@/lib/events/calendar";
import { getEvent, guestPath } from "@/lib/events/events";
import { guestByToken } from "@/lib/events/guests";

export const dynamic = "force-dynamic";

/** The event for a guest's own calendar, with the exact address if they've said yes. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; guest: string }> }) {
  const { slug, guest: token } = await params;
  const event = getEvent(slug);
  const guest = event && guestByToken(event, token);
  if (!event || !guest) return new Response("Not found", { status: 404 });
  return calendarResponse(event, guestPath(event.slug, guest.token), guest.confirmed === 1 && guest.answer === "yes");
}
