import { notFound, redirect } from "next/navigation";
import { EventForm } from "@/components/events/event-form";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getEvent, paperOf, photoOf, spotOf, whenOf } from "@/lib/events/events";
import { fieldsOf } from "@/lib/events/time";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";

export const metadata = { title: "Change event" };

export default async function EditEventPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const event = getEvent((await params).slug);
  if (!event) notFound();
  const paper = paperOf(event);
  return (
    <main className="min-h-screen pb-20">
      <EventForm
        id={event.id}
        initial={{
          title: event.title,
          ...fieldsOf(whenOf(event)),
          zone: event.zone,
          place: event.place,
          about: event.about,
          audience: event.audience,
          address: event.address,
          link: event.link,
          places: event.places == null ? "" : String(event.places),
          gettingIn: event.getting_in,
          paper: paper?.kind ?? "",
          paperWords: paper?.words ?? "",
        }}
        photo={paper ? null : photoOf(event)}
        coverId={event.cover_media_id}
        spot={spotOf(event)}
        head={{ handle: config.displayHandle, me: getProfile(), unread: unreadCount(), activity: unreadActivityCounts().total, back: `/manage/events/${event.slug}` }}
      />
    </main>
  );
}
