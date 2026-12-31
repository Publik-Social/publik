import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EventPage } from "@/components/events/event-page";
import { eventPath, getEvent } from "@/lib/events/events";
import { guestByToken } from "@/lib/events/guests";
import { requestClock } from "@/lib/relative";

export const dynamic = "force-dynamic";
// the address is the guest's own: keep it out of search and out of referrers, and say nothing in a preview
export const metadata: Metadata = { title: "Your answer", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** A guest's own page, from the link in their email. Opening it saves nothing: mail scanners open links too. */
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string; guest: string }>; searchParams: Promise<{ change?: string }> }) {
  const { slug, guest: token } = await params;
  const event = getEvent(slug);
  if (!event) notFound();
  const guest = guestByToken(event, token);
  // removed, or a link that lost its end on the way: the event itself is the best place to be
  if (!guest) redirect(eventPath(event.slug));
  return <EventPage event={event} guest={guest} now={requestClock()} change={(await searchParams).change ?? null} />;
}
