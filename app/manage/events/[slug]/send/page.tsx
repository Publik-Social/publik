import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { InviteByEmail } from "@/components/events/invite";
import { B, EventLine, S, T1 } from "@/components/events/parts";
import { ShareEvent } from "@/components/events/share-event";
import { frame, measure } from "@/components/page-frame";
import { buttonVariants } from "@/components/ui/button";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { eventPath, getEvent, isOpen, whenOf } from "@/lib/events/events";
import { day, hours } from "@/lib/events/time";
import { eventCard } from "@/lib/events/view";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";
import { unreadCount } from "@/lib/social";

export const metadata = { title: "Who should know?" };

/**
 * After an event is made, and any time later: who should know. Nothing has
 * been sent yet. Publik sends the invitations by email; without email
 * connected she writes one in her own mail program.
 */
export default async function SendEventPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const event = getEvent((await params).slug);
  if (!event) notFound();
  const now = requestClock();
  const profile = getProfile();
  const url = siteOrigin() + eventPath(event.slug);
  const card = eventCard(event, now);
  const words = `Hi!\n\n${event.title}\n${day(event.starts_at, event.zone, now)}, ${hours(whenOf(event))}\n${card.place}\n\nCan you come? You don’t need an account to answer:\n${url}\n\n${profile.name.split(/\s+/)[0]}`;
  const mail = `mailto:?subject=${encodeURIComponent(`${event.title}, ${day(event.starts_at, event.zone, now)}`)}&body=${encodeURIComponent(words.replace(/\n/g, "\r\n"))}`;
  const side = "w-[92px]";
  return (
    <main className="min-h-screen pb-20">
      <AppHeader
        handle={config.displayHandle}
        me={profile}
        authed
        unread={unreadCount()}
        activity={unreadActivityCounts().total}
        back={`/manage/events/${event.slug}`}
        tabs={false}
        folio={{ section: "Event" }}
        action={
          <Link href={eventPath(event.slug)} className={buttonVariants({ variant: "secondary" })}>
            Done
          </Link>
        }
      />
      <div className={`${frame} pt-6 lg:pt-10`}>
        <div className={measure}>
          <h1 className={T1}>Who should know?</h1>
          <div className="mt-5 mb-6">
            <EventLine event={card} />
          </div>
          <Way title="Send the link" line={url.replace(/^https?:\/\//, "")}>
            <ShareEvent url={url} label="Copy" variant="default" className={side} />
          </Way>
          <Way title="Put it in an essay or a group" line="Paste the link on a line of its own">
            <ShareEvent url={url} label="Copy" className={side} />
          </Way>
          <Way title="Invite by email" line="They don’t need an account">
            {emailConnected() && isOpen(event) ? (
              <InviteByEmail id={event.id} mail={mail} className={side} />
            ) : (
              <a href={mail} className={buttonVariants({ variant: "secondary", size: "lg", className: side })}>
                Write
              </a>
            )}
          </Way>
          {event.audience === "everyone" && (
            <Way title="Tell your followers" line="A post in their feed">
              <Link href={`/compose?share=${encodeURIComponent(url)}`} className={buttonVariants({ variant: "secondary", size: "lg", className: side })}>
                Post
              </Link>
            </Way>
          )}
        </div>
      </div>
    </main>
  );
}

function Way({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t py-4 last:border-b">
      <div className="min-w-0">
        <p className={`${B} font-medium`}>{title}</p>
        <p className={`${S} truncate`}>{line}</p>
      </div>
      {children}
    </div>
  );
}
