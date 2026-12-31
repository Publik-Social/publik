import Link from "next/link";
import { EventLine, S } from "@/components/events/parts";
import { buttonVariants } from "@/components/ui/button";
import { listEvents, type EventRow } from "@/lib/events/events";
import { eventCard } from "@/lib/events/view";

/** The Events tab on her page: what's coming, soonest first, and what has been behind a tap. */
export function EventsTab({ owner = false, now }: { owner?: boolean; now: number }) {
  const { coming, past } = listEvents({ visitor: !owner });
  const rows = (events: EventRow[]) =>
    events.map((e) => (
      <li key={e.id} className="border-b">
        <Link href={`/events/${e.slug}`} className="block py-4">
          <EventLine event={eventCard(e, now)} />
          {owner && e.audience === "invited" && <p className={`${S} mt-1 pl-20`}>Only people you invite can see it</p>}
        </Link>
      </li>
    ));
  return (
    <section aria-label="Events" className="-mt-4 w-full max-w-(--measure)">
      {coming.length > 0 ? <ul>{rows(coming)}</ul> : <p className={`${S} border-b py-5`}>Nothing planned right now.</p>}
      {owner && (
        <Link href="/events/new" className={buttonVariants({ variant: "secondary", className: "mt-4" })}>
          New event
        </Link>
      )}
      {past.length > 0 && (
        <details className="mt-4">
          <summary className={`${S} w-fit cursor-pointer py-2 underline underline-offset-[3px] hover:text-foreground`}>Past events</summary>
          <ul>{rows(past)}</ul>
        </details>
      )}
    </section>
  );
}
