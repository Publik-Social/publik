import { CalendarDays, MapPin, Video } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { AppHeader, domainOf } from "@/components/app-header";
import { AskHost } from "@/components/events/ask-host";
import { Answering } from "@/components/events/answering";
import { GuestAnswer } from "@/components/events/guest-answer";
import { B, bigButton, Cover, Fact, Part, S, Status, T1 } from "@/components/events/parts";
import { ShareEvent } from "@/components/events/share-event";
import { frame } from "@/components/page-frame";
import { buttonVariants } from "@/components/ui/button";
import { VideoEmbed } from "@/components/video-embed";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { countComing, guestsGetEmail, placesLeft, type Guest } from "@/lib/events/guests";
import { eventPath, guestPath, isOnline, isOver, joinLink, openPlace, paperOf, photoOf, spotOf, whenOf, type EventRow } from "@/lib/events/events";
import { FORGET_DAYS, takesQuestions } from "@/lib/events/post";
import { clock, day, hours, reminderAt, wall, zoneName } from "@/lib/events/time";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { parseVideoUrl } from "@/lib/video-links";
import Link from "next/link";

/**
 * One event, for a visitor, for a guest who has answered (`guest`: their own
 * page, from the link in their email) and for her. Always the same page;
 * what differs is one line above the name, and the buttons.
 */
export function EventPage({ event, guest = null, authed = false, now, change = null }: { event: EventRow; guest?: Guest | null; authed?: boolean; now: number; /** opens the sheet to change their answer */ change?: string | null }) {
  const profile = getProfile();
  const host = profile.name || config.displayHandle;
  const first = host.split(/\s+/)[0];
  const over = isOver(event, now);
  const open = !event.cancelled_at && !over;
  const left = placesLeft(event, guest ?? undefined);
  const { day: date, monthName } = wall(event.starts_at, event.zone);
  const online = isOnline(event);
  const theDay = day(event.starts_at, event.zone, now);

  const coming = guest?.confirmed === 1 && guest.answer === "yes";
  const kept = coming || authed;
  const link = joinLink(event);
  const secrets = [!online && event.address && "address", link && "link"].filter(Boolean);
  const hidden = open && !kept && left !== 0 && secrets.length > 0;
  const moved = event.moved_at && event.was_starts_at && event.was_starts_at !== event.starts_at;
  const wasDay = moved ? day(event.was_starts_at!, event.zone, now) : "";
  const news = moved && open ? (wasDay === theDay ? `New time. It was ${clock(event.was_starts_at!, event.zone)}.` : `New day. It was ${wasDay}.`) : null;

  const recording = over && !event.cancelled_at ? event.recording : "";
  // a video from a site we know plays where the picture was
  const film = parseVideoUrl(recording);

  const answered = guest?.confirmed ? { yes: guest.people > 1 ? `You’re coming, ${guest.people} people` : "You’re coming", maybe: "You said maybe", no: "You said you can’t come", wait: "You hear from us when there’s room" }[guest.answer] : null;
  const status = event.cancelled_at
    ? "Cancelled"
    : over
      ? "This event is over"
      : guest?.invited
        ? `${first} invites you`
        : guest && !guest.confirmed
        ? `One step left, ${guest.name.split(/\s+/)[0]}`
        : // they answered before it moved: that's the news
          news && (!guest || guest.answered_at < event.moved_at!)
          ? news
          : (answered ?? (left === 0 && event.places ? `All ${event.places} places are taken` : null));

  // "You get a reminder on Wednesday": only when one will come
  const remind = reminderAt(whenOf(event));
  const reminder = coming && guest?.email && !guest.unreachable && emailConnected() && now < remind ? `You get a reminder on ${wall(remind, event.zone).weekday}.` : null;

  return (
    <main className="min-h-screen pb-24">
      {authed ? (
        <AppHeader
          handle={config.displayHandle}
          me={profile}
          authed
          unread={unreadCount()}
          activity={unreadActivityCounts().total}
          back="/?kind=events"
          folio={{ section: "Event" }}
          action={
            <Link href={`/manage/events/${event.slug}/edit`} className={buttonVariants({ variant: "secondary" })}>
              Edit
            </Link>
          }
        />
      ) : (
        <AppHeader handle={config.displayHandle} me={profile} bare folio={{ section: domainOf(config.displayHandle) }} />
      )}
      <div className={`${frame} grid pt-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:pt-9`}>
        <div className="lg:col-start-1 lg:row-start-1">
          {film ? <VideoEmbed video={film} /> : <Cover photo={photoOf(event)} spot={spotOf(event)} paper={paperOf(event)?.kind} day={date} month={monthName} tall />}
        </div>
        <div className="mt-5 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
          {status && <Status bad={event.cancelled_at != null}>{status}</Status>}
          <h1 className={T1}>{event.title}</h1>
          <Link href="/" className="mt-2 inline-flex max-w-full items-center gap-2 hover:underline">
            <ActorAvatar src={profile.avatarUrl} name={host} handle={config.displayHandle} size={24} />
            <span className={`${B} truncate`}>{host}</span>
          </Link>
          <div className="mt-5 grid gap-3">
            <Fact icon={CalendarDays} main={theDay} more={hours(whenOf(event)) + (link ? `, ${zoneName(event.zone)}` : "")} />
            {!(kept && online) && (
              <Fact
                icon={MapPin}
                main={kept ? event.address || event.place : openPlace(event)}
                more={kept ? event.address && event.place : hidden ? `You get the ${secrets.join(" and the ")} when you’ve said yes` : undefined}
              />
            )}
            {kept && link && (
              <Fact
                icon={online ? MapPin : Video}
                main={
                  <a href={link} target="_blank" rel="noreferrer noopener" className="text-highlight underline underline-offset-[3px]">
                    {link.replace(/^https?:\/\//i, "")}
                  </a>
                }
                more={online ? "Online" : "Join online"}
              />
            )}
          </div>

          {authed ? (
            <div className="mt-6 grid gap-2">
              <Link href={`/manage/events/${event.slug}`} className={buttonVariants({ size: "lg", className: bigButton })}>
                Guest list
              </Link>
              {open && <ShareEvent url={siteOrigin() + eventPath(event.slug)} />}
              <p className={`${S} text-center`}>{tally(countComing(event.id), event.places == null ? null : placesLeft(event))}</p>
            </div>
          ) : open && guest ? (
            <GuestAnswer
              slug={event.slug}
              guest={{ token: guest.token, name: guest.name, answer: guest.answer, people: guest.people, message: guest.message, confirmed: guest.confirmed === 1, invited: guest.invited === 1 }}
              host={first}
              left={left}
              places={event.places}
              reminder={reminder}
              calendar={`${guestPath(event.slug, guest.token)}/calendar`}
              change={change}
            />
          ) : open ? (
            <Answering slug={event.slug} host={first} left={left} byEmail={guestsGetEmail()} forgetDays={FORGET_DAYS} />
          ) : null}
          {recording && !film && (
            <a href={recording} target="_blank" rel="noreferrer noopener" className={buttonVariants({ size: "lg", variant: authed ? "secondary" : "default", className: `${bigButton} ${authed ? "mt-2" : "mt-6"}` })}>
              Watch it
            </a>
          )}
        </div>
        <div className="mt-6 min-w-0 lg:col-start-1 lg:row-start-2 lg:mt-8">
          {event.cancelled_at && event.cancel_note && <Part title={`From ${first}`}>{event.cancel_note}</Part>}
          {event.getting_in && <Part title="Getting in">{event.getting_in}</Part>}
          {event.about && <Part title="About">{event.about}</Part>}
          {!authed && !over && takesQuestions() && (
            <Part title="Questions?">
              <AskHost slug={event.slug} host={first} />
            </Part>
          )}
        </div>
      </div>
    </main>
  );
}

/** "8 coming, 8 places left" */
export function tally(coming: number, left: number | null): string {
  return `${coming.toLocaleString("en-GB")} coming${left == null ? "" : left === 0 ? ", no places left" : `, ${left.toLocaleString("en-GB")} ${left === 1 ? "place" : "places"} left`}`;
}
