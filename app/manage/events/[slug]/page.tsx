import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GuestList } from "@/components/events/guest-list";
import { tally } from "@/components/events/event-page";
import { B, S } from "@/components/events/parts";
import { ManageShell } from "@/components/manage-shell";
import { Message } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { leftThisMonth } from "@/lib/email/usage";
import { eventPath, getEvent, isOver, whenOf } from "@/lib/events/events";
import { countComing, listGuests, nameOf, placesLeft, reachable } from "@/lib/events/guests";
import { countWaitingMail } from "@/lib/events/post";
import { dayAndTime } from "@/lib/events/time";
import { requestClock } from "@/lib/relative";

export const metadata = { title: "Guest list" };

/** Manage > Events > one event: who is coming, writing to them, and adding someone. Only she ever sees it. */
export default async function ManageEventPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const event = getEvent((await params).slug);
  if (!event) notFound();
  const guests = listGuests(event.id);
  const onTheWay = countWaitingMail(event.id);
  return (
    <ManageShell
      current="events"
      heading={event.title}
      back="/manage/events"
      action={
        <Link href={`/manage/events/${event.slug}/edit`} className={buttonVariants({ variant: "secondary" })}>
          Edit
        </Link>
      }
    >
      <div className="-mt-2">
        {event.cancelled_at && (
          <div className="mb-4">
            <Message>Cancelled. The page stays up and says so.</Message>
          </div>
        )}
        <p className={`${B} font-medium`}>{tally(countComing(event.id), placesLeft(event))}</p>
        <p className={S}>
          {dayAndTime(whenOf(event), requestClock())}
          {onTheWay > 0 && `. ${onTheWay} ${onTheWay === 1 ? "email is" : "emails are"} on the way.`}
        </p>
        <GuestList
          event={{ id: event.id, slug: event.slug, title: event.title, url: siteOrigin() + eventPath(event.slug), cancelled: event.cancelled_at != null, over: isOver(event), recording: event.recording }}
          guests={guests.map((g) => ({ id: g.id, name: nameOf(g), email: g.email, people: g.people, message: g.message, answer: g.answer, confirmed: g.confirmed === 1, invited: g.invited === 1, unreachable: g.unreachable === 1 }))}
          mail={{ on: emailConnected(), left: leftThisMonth(), yes: reachable(guests, ["yes"]).length, maybe: reachable(guests, ["maybe"]).length, wait: reachable(guests, ["wait"]).length }}
        />
      </div>
    </ManageShell>
  );
}
