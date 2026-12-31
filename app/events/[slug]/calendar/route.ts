import { calendarResponse } from "@/lib/events/calendar";
import { getEvent } from "@/lib/events/events";

export const dynamic = "force-dynamic";

/** The event as a calendar file anyone may have: without the exact address. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const event = getEvent((await params).slug);
  return event ? calendarResponse(event) : new Response("Not found", { status: 404 });
}
