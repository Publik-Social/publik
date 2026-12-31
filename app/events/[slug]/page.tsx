import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventPage } from "@/components/events/event-page";
import { isAuthed } from "@/lib/auth";
import { siteOrigin } from "@/lib/email/config";
import { coverPath, eventPath, getEvent } from "@/lib/events/events";
import { previewLine } from "@/lib/events/view";
import { requestClock } from "@/lib/relative";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

/** What a link to the event shows in a chat or a post: the picture, the name, the day and the open part of the place. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const event = getEvent((await params).slug);
  if (!event) return {};
  const title = event.cancelled_at ? `Cancelled: ${event.title}` : event.title;
  const description = previewLine(event, requestClock());
  const url = siteOrigin() + eventPath(event.slug);
  return {
    title,
    description,
    alternates: { canonical: url },
    // for invited people: not for search engines
    ...(event.audience === "invited" && { robots: { index: false, follow: false }, referrer: "no-referrer" as const }),
    openGraph: { title, description, url, type: "website", images: [{ url: siteOrigin() + coverPath(event), width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
  };
}

export default async function Page({ params }: Params) {
  const event = getEvent((await params).slug);
  if (!event) notFound();
  return <EventPage event={event} authed={await isAuthed()} now={requestClock()} />;
}
