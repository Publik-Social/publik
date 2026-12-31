import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { Door } from "@/components/events/door";
import { frame, measure } from "@/components/page-frame";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getEvent } from "@/lib/events/events";
import { listGuests, nameOf } from "@/lib/events/guests";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";

export const metadata = { title: "At the door" };

/** Ticking people off as they come, one-handed on a phone; also the list to print. */
export default async function DoorPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ print?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const event = getEvent((await params).slug);
  if (!event) notFound();
  const guests = listGuests(event.id).filter((g) => g.answer === "yes" && g.confirmed);
  return (
    <main className="min-h-screen pb-20">
      <div className="print:hidden">
        <AppHeader handle={config.displayHandle} me={getProfile()} authed unread={unreadCount()} activity={unreadActivityCounts().total} back={`/manage/events/${event.slug}`} tabs={false} folio={{ section: event.title }} />
      </div>
      <div className={`${frame} pt-6`}>
        <div className={measure}>
          <Door id={event.id} title={event.title} guests={guests.map((g) => ({ id: g.id, name: nameOf(g), people: g.people, here: g.here, message: g.message }))} print={(await searchParams).print === "1"} />
        </div>
      </div>
    </main>
  );
}
