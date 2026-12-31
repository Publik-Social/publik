import { eventPicture } from "@/lib/events/cover";
import { getEvent } from "@/lib/events/events";

export const dynamic = "force-dynamic";

/** The picture for link previews and emails: the photo, or the date on warm paper (lib/events/cover). */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const event = getEvent((await params).slug);
  if (!event) return new Response("Not found", { status: 404 });
  const { data, type } = await eventPicture(event);
  return new Response(new Uint8Array(data), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" } });
}
