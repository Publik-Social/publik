"use client";

import Link from "next/link";
import { Answering } from "@/components/events/answering";
import { buttonVariants } from "@/components/ui/button";
import type { Invitation } from "@/lib/events/invitation";
import { PAPERS } from "@/lib/events/paper";
import { placed } from "@/lib/events/spot";

const wide = buttonVariants({ size: "lg", className: "h-12 w-full no-underline!" });

/**
 * An event in an essay or a group: its picture, whose it is, when, and one
 * button. The same lines as the event's page, and answering opens the same
 * sheet over the text. Beside each other where there's room. `!` where an
 * essay's own style for links and pictures would win.
 */
export function InvitationCard({ event, authed = false, className = "" }: { event: Invitation; authed?: boolean; className?: string }) {
  return (
    <div className={`@container font-sans text-[16px] leading-[1.5] [font-feature-settings:normal] ${className}`}>
      <div className="overflow-hidden rounded-(--r-media) border bg-card text-foreground @[560px]:grid @[560px]:grid-cols-[52%_1fr]">
        <Picture event={event} />
        <div className="flex min-w-0 flex-col justify-center px-5 pt-[18px] pb-5 @[560px]:px-6 @[560px]:py-6">
          <p className={`text-[14px] leading-[1.45] font-semibold ${event.cancelled ? "text-destructive" : "text-highlight"}`}>{event.status}</p>
          <p className="mt-0.5 font-serif text-[27px] leading-[1.12] tracking-[-0.018em] text-balance break-words">
            <Link href={event.href} className="text-foreground! no-underline! hover:underline! hover:decoration-1! hover:underline-offset-4!">
              {event.title}
            </Link>
          </p>
          {event.when && <p className="mt-2.5 text-[15px] font-semibold">{event.when}</p>}
          {event.more && <p className="text-[15px] break-words text-muted-foreground">{event.more}</p>}
          {event.open ? (
            authed ? (
              <Link href={`/manage/events/${event.slug}`} className={`${wide} mt-4 text-primary-foreground!`}>
                Guest list
              </Link>
            ) : (
              <Answering slug={event.slug} host={event.host} left={event.left} byEmail={event.byEmail} forgetDays={event.forgetDays} inCard />
            )
          ) : (
            event.recording && (
              <a href={event.recording} target="_blank" rel="noreferrer noopener" className={`${wide} mt-4 text-primary-foreground!`}>
                Watch it
              </a>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function Picture({ event }: { event: Invitation }) {
  const size = "aspect-[40/21] w-full @[560px]:aspect-auto @[560px]:h-full @[560px]:min-h-[250px]";
  if (event.photo) {
    return (
      <div className={`relative ${size}`} style={event.paper ? { background: PAPERS[event.paper].ground } : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={event.photo}
          alt=""
          loading="lazy"
          style={event.paper ? undefined : placed(event.spot)}
          className={`absolute inset-0 m-0! size-full! rounded-none! ${event.paper ? "object-contain" : "object-cover"}`}
        />
      </div>
    );
  }
  return (
    <div className={`flex flex-col items-center justify-center bg-warm font-serif text-foreground ${size}`} aria-hidden>
      <span className="flex h-[.73em] items-start text-[104px] leading-[0.73] font-light tracking-[-0.05em]">
        <span className="translate-y-[.1em]">{event.day}</span>
      </span>
      <span className="mt-4 text-[21px] leading-[1.2]">{event.month}</span>
    </div>
  );
}
