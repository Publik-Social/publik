import Link from "next/link";
import { redirect } from "next/navigation";
import { EventLine } from "@/components/events/parts";
import { ManageShell } from "@/components/manage-shell";
import { Empty, Section } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { listEvents, type EventRow } from "@/lib/events/events";
import { eventCard } from "@/lib/events/view";
import { requestClock } from "@/lib/relative";

export const metadata = { title: "Events" };

/** Manage > Events: every event, each leading to its guest list. */
export default async function ManageEventsPage() {
  if (!(await isAuthed())) redirect("/login");
  const { coming, past } = listEvents();
  const now = requestClock();
  const rows = (events: EventRow[]) => (
    <ul className="divide-y">
      {events.map((e) => (
        <li key={e.id}>
          <Link href={`/manage/events/${e.slug}`} className="block py-4">
            <EventLine event={eventCard(e, now)} />
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <ManageShell
      current="events"
      action={
        <Link href="/events/new" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          New event
        </Link>
      }
    >
      <div className="-mt-4">{coming.length > 0 ? rows(coming) : <Empty>Nothing planned.</Empty>}</div>
      {past.length > 0 && <Section title="Past events">{rows(past)}</Section>}
    </ManageShell>
  );
}
