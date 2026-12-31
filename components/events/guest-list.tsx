"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Ellipsis } from "lucide-react";
import { addPersonAction, cancelEventAction, changePersonAction, countInAction, deleteEventAction, removePersonAction, setRecordingAction, writeToGuestsAction } from "@/app/events/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { B, bigButton, EventSheet, Field, HowMany, Pick, Problem, S } from "@/components/events/parts";
import { ShareEvent } from "@/components/events/share-event";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Answer } from "@/lib/events/guests";

type Person = { id: string; name: string; email: string | null; people: number; message: string; answer: Answer; confirmed: boolean; /** and hasn't answered */ invited: boolean; unreachable: boolean };
type Event = { id: string; slug: string; title: string; url: string; cancelled: boolean; over: boolean; /** what people can watch now it has been */ recording: string };
type Mail = { on: boolean; /** emails left this month; null = no limit */ left: number | null; yes: number; maybe: number; wait: number };
type Open = "write" | "add" | "more" | "cancel" | "delete" | "recording" | Person | null;

type Tab = Answer | "invited";
const TABS: [Tab, string][] = [
  ["yes", "Coming"],
  ["maybe", "Maybe"],
  ["wait", "If there’s room"],
  ["no", "Can’t come"],
  ["invited", "No answer"],
];
const tabOf = (g: Person): Tab => (g.invited ? "invited" : g.answer);
const EMPTY: Record<Tab, string> = { yes: "Nobody has said yes yet.", maybe: "No maybes.", wait: "Nobody is waiting.", no: "Nobody has said no.", invited: "Everyone has answered." };
const persons = (n: number) => (n === 1 ? "1 person" : `${n} people`);

/** The guest list: who answered what, and the few things she does with it. */
export function GuestList({ event, guests, mail }: { event: Event; guests: Person[]; mail: Mail }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("yes");
  const [open, setOpen] = useState<Open>(null);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const close = () => setOpen(null);
  const act = (work: () => Promise<unknown>, then: () => void = close) =>
    start(async () => {
      setFailed(false);
      try {
        await work();
        then();
        router.refresh();
      } catch {
        setFailed(true);
      }
    });
  const shown = guests.filter((g) => tabOf(g) === tab).sort((a, b) => Number(a.confirmed) - Number(b.confirmed));
  const live = !event.cancelled && !event.over;
  const canWrite = mail.on && mail.yes + mail.maybe > 0;

  return (
    <>
      <div className="mt-4 flex gap-2">
        {canWrite ? (
          <Button size="lg" className="flex-1 px-3" onClick={() => setOpen("write")}>
            Write to guests
          </Button>
        ) : (
          <Link href={`/manage/events/${event.slug}/send`} className={buttonVariants({ size: "lg", className: "flex-1 px-3" })}>
            Invite people
          </Link>
        )}
        <Button variant="secondary" size="lg" className="flex-1 px-3" onClick={() => setOpen("add")}>
          Add a person
        </Button>
        <Button variant="secondary" size="icon-lg" aria-label="More" title="More" onClick={() => setOpen("more")}>
          <Ellipsis strokeWidth={1.7} />
        </Button>
      </div>

      {event.over && !event.cancelled && (
        <button type="button" onClick={() => setOpen("recording")} className="mt-4 flex min-h-[52px] w-full items-center justify-between gap-4 rounded-(--r-media) border bg-card px-4 py-3 text-left">
          <span className={B}>Recording</span>
          <span className={`${S} flex min-w-0 items-center gap-1.5`}>
            <span className="truncate">{event.recording ? event.recording.replace(/^https?:\/\/(www\.)?/i, "") : "Add a link"}</span>
            <ChevronRight className="size-4 shrink-0" strokeWidth={1.6} aria-hidden />
          </span>
        </button>
      )}

      <div role="tablist" aria-label="Answers" className="no-scrollbar mt-4 flex gap-[26px] overflow-x-auto border-b px-1 pt-2 max-sm:gap-[18px]">
        {TABS.filter(([key]) => (key !== "wait" && key !== "invited") || key === tab || guests.some((g) => tabOf(g) === key)).map(([key, name]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => setTab(key)}
            className={`tab-line relative shrink-0 pb-3 text-[14px] whitespace-nowrap transition-colors ${tab === key ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {name}
          </button>
        ))}
      </div>
      {failed && open === null && (
        <div className="pt-4">
          <Problem>That didn’t work. Try again.</Problem>
        </div>
      )}
      {shown.length === 0 ? (
        <p className={`${S} py-4`}>{EMPTY[tab]}</p>
      ) : (
        <ul>
          {shown.map((g) => (
            <li key={g.id} className="flex min-h-[68px] items-center gap-3 border-b py-2.5">
              <button type="button" onClick={() => setOpen(g)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`${g.name}, change or remove`}>
                <ActorAvatar name={g.name} size={36} />
                <span className="min-w-0 flex-1">
                  <span className={`${B} block font-medium break-words`}>{g.name}</span>
                  {g.message && <span className={`${S} block break-words`}>“{g.message}”</span>}
                  {g.invited ? (
                    <span className={`${S} block break-all`}>{g.unreachable ? "The invitation didn’t arrive" : g.email !== g.name ? g.email : "Invited"}</span>
                  ) : !g.confirmed ? (
                    <span className={`${S} block`}>Hasn’t confirmed by email</span>
                  ) : g.unreachable ? (
                    <span className={`${S} block`}>Emails to them don’t arrive</span>
                  ) : (
                    !g.email && !event.over && g.answer !== "no" && <span className={`${S} block`}>No email</span>
                  )}
                </span>
                {(g.confirmed || g.answer !== "yes") && g.answer !== "no" && g.answer !== "maybe" && !g.invited && <span className={`${S} shrink-0`}>{persons(g.people)}</span>}
              </button>
              {!g.confirmed && !g.invited && (
                <Button variant="secondary" disabled={busy} onClick={() => act(() => countInAction(event.id, g.id))}>
                  Count them in
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {open === "write" && <Write event={event} mail={mail} guests={guests} onClose={close} />}
      {open === "add" && (
        <EventSheet title="Add a person" onClose={close}>
          <AddPerson id={event.id} byEmail={mail.on} onDone={close} />
        </EventSheet>
      )}
      {open === "more" && (
        <EventSheet title="More" onClose={close}>
          <ul className="-my-2">
            <More href={event.url}>See the page</More>
            {live && <More href={`/manage/events/${event.slug}/send`}>Invite people</More>}
            <More href={`/manage/events/${event.slug}/door`}>Tick off at the door</More>
            <More href={`/manage/events/${event.slug}/door?print=1`}>Print the list</More>
            {live && <More onClick={() => setOpen("cancel")}>Cancel the event</More>}
            {(!live || guests.length === 0) && <More onClick={() => setOpen("delete")}>Delete the event</More>}
          </ul>
          <ShareEvent url={event.url} />
        </EventSheet>
      )}
      {open === "recording" && <Recording event={event} onClose={close} />}
      {open === "cancel" && <Cancel event={event} mail={mail} guests={guests} busy={busy} failed={failed} onClose={close} onCancel={(note) => act(() => cancelEventAction(event.id, note))} />}
      {open === "delete" && (
        <EventSheet title="Delete the event?" onClose={close}>
          <p className={B}>The page and the guest list go for good. People who open the link find nothing there.</p>
          {failed && <Problem>That didn’t work. Try again.</Problem>}
          <div className="grid gap-2">
            <Button variant="destructive" size="lg" className={bigButton} disabled={busy} onClick={() => start(() => deleteEventAction(event.id))}>
              Delete it
            </Button>
            <Button variant="secondary" size="lg" className={bigButton} onClick={close}>
              Keep it
            </Button>
          </div>
        </EventSheet>
      )}
      {open !== null && typeof open === "object" && (
        <OnePerson
          key={open.id}
          person={open}
          busy={busy}
          failed={failed}
          onClose={close}
          onSave={(input) => act(() => changePersonAction(event.id, open.id, input))}
          onRemove={() => act(() => removePersonAction(event.id, open.id))}
        />
      )}
    </>
  );
}

function More({ href, onClick, children }: { href?: string; onClick?: () => void; children: ReactNode }) {
  const look = `${B} flex min-h-[52px] w-full items-center justify-between gap-4 text-left`;
  const arrow = <ChevronRight className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} aria-hidden />;
  return (
    <li className="border-b last:border-b-0">
      {href ? (
        <Link href={href} className={look}>
          {children}
          {arrow}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={look}>
          {children}
          {arrow}
        </button>
      )}
    </li>
  );
}

/** Name and number are enough: many answer by text message. */
export function AddPerson({ id, byEmail, here = false, onDone }: { id: string; byEmail: boolean; /** they're at the door */ here?: boolean; onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [people, setPeople] = useState(1);
  const [problem, setProblem] = useState<"name" | "email" | "failed" | null>(null);
  const [busy, start] = useTransition();
  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const wrong = await addPersonAction(id, { name, email, people, answer: "yes", here }).catch(() => "failed" as const);
          setProblem(wrong);
          if (wrong) return;
          onDone();
          router.refresh();
        });
      }}
    >
      <Field label="Name" error={problem === "name" ? "Write a name." : null}>
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" autoFocus />
      </Field>
      <HowMany name="How many" value={people} onChange={setPeople} />
      {byEmail && !here && (
        <Field label="Email, if they want one" hint="For the reminder and any changes. Nothing is sent now." error={problem === "email" ? "Check the email address." : null}>
          <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="off" autoCapitalize="none" maxLength={254} />
        </Field>
      )}
      {problem === "failed" && <Problem>That didn’t save. Try again.</Problem>}
      <Button type="submit" size="lg" className={bigButton} disabled={busy}>
        {busy ? "Adding…" : here ? "They’re here" : "Add"}
      </Button>
    </form>
  );
}

function OnePerson({ person, busy, failed, onClose, onSave, onRemove }: { person: Person; busy: boolean; failed: boolean; onClose: () => void; onSave: (input: { answer: Answer; people: number }) => void; onRemove: () => void }) {
  const [answer, setAnswer] = useState<Answer | null>(person.invited ? null : person.answer);
  const [people, setPeople] = useState(person.people);
  return (
    <EventSheet title={person.name} onClose={onClose}>
      {person.message && <p className={`${B} break-words`}>“{person.message}”</p>}
      {person.email && (
        <p className={`${B} break-all`}>
          <a href={`mailto:${person.email}`} className="underline underline-offset-[3px]">
            {person.email}
          </a>
        </p>
      )}
      <Pick<Answer>
        name={person.invited ? "What they told you" : "Answer"}
        options={[["yes", "Coming"], ["maybe", "Maybe"], ...(person.answer === "wait" ? ([["wait", "If there’s room"]] as [Answer, string][]) : []), ["no", "Can’t come"]]}
        value={answer}
        onChange={setAnswer}
      />
      {(answer === "yes" || answer === "wait") && <HowMany name="How many" value={people} onChange={setPeople} />}
      {failed && <Problem>That didn’t work. Try again.</Problem>}
      <div className="grid gap-2">
        <Button size="lg" className={bigButton} disabled={busy || !answer} onClick={() => answer && onSave({ answer, people })}>
          Save
        </Button>
        <Button variant="destructive" size="lg" className={bigButton} disabled={busy} onClick={onRemove}>
          Remove from the list
        </Button>
      </div>
    </EventSheet>
  );
}

/** the first few by name, so a big event still fits a phone */
function some(guests: Person[]): string {
  const names = guests.map((g) => g.name);
  return new Intl.ListFormat("en-GB").format(names.length > 6 ? [...names.slice(0, 5), `${names.length - 5} more`] : names);
}
const reached = (guests: Person[], answers: Answer[]) => guests.filter((g) => g.confirmed && g.email && !g.unreachable && answers.includes(g.answer));
const missed = (guests: Person[], answers: Answer[]) => guests.filter((g) => g.confirmed && (!g.email || g.unreachable) && answers.includes(g.answer));
const noEmail = (guests: Person[]) => (guests.length === 0 ? "" : ` ${some(guests)} ${guests.length === 1 ? "has" : "have"} no email.`);

function Write({ event, mail, guests, onClose }: { event: Event; mail: Mail; guests: Person[]; onClose: () => void }) {
  const [text, setText] = useState("");
  // when nobody has said yes, the maybes are who there is
  const [maybes, setMaybes] = useState(mail.yes === 0);
  const [sent, setSent] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const who: Answer[] = maybes ? ["yes", "maybe"] : ["yes"];
  const to = reached(guests, who);
  const send = () =>
    start(async () => {
      try {
        const done = await writeToGuestsAction(event.id, { text, maybes });
        if ("sent" in done) return setSent(done.sent);
        setProblem(
          done.problem === "text"
            ? "Write something first."
            : done.problem === "limit"
              ? `This goes to ${to.length} people, and you have ${done.left} emails left this month.`
              : done.problem === "nobody"
                ? "There’s nobody to send it to."
                : "Email isn’t connected any more.",
        );
      } catch {
        setProblem("That didn’t send. What you wrote is still here, so try again.");
      }
    });
  if (sent !== null) {
    return (
      <EventSheet title="It’s on its way" onClose={onClose}>
        <p className={B} role="status">
          To {persons(sent)}.
        </p>
        <Button size="lg" className={bigButton} onClick={onClose}>
          Done
        </Button>
      </EventSheet>
    );
  }
  return (
    <EventSheet title="Write to guests" onClose={onClose}>
      <Field label="Your message" hint={`Goes to ${to.length ? some(to) : "nobody"}.${noEmail(missed(guests, who))}`}>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} className="min-h-[116px]" autoFocus />
      </Field>
      {mail.maybe > 0 && mail.yes > 0 && (
        <label className={`${B} flex min-h-11 cursor-pointer items-center gap-3`}>
          <input type="checkbox" checked={maybes} onChange={(e) => setMaybes(e.target.checked)} className="size-5 accent-(--action)" />
          Also to those who said maybe
        </label>
      )}
      {problem && <Problem>{problem}</Problem>}
      <Button size="lg" className={bigButton} disabled={busy || to.length === 0} onClick={send}>
        {busy ? "Sending…" : "Send"}
      </Button>
    </EventSheet>
  );
}

function Recording({ event, onClose }: { event: Event; onClose: () => void }) {
  const router = useRouter();
  const [link, setLink] = useState(event.recording);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const save = () =>
    start(async () => {
      setProblem(null);
      try {
        if (await setRecordingAction(event.id, link)) return setProblem("That link doesn’t work. Copy the whole address.");
        onClose();
        router.refresh();
      } catch {
        setProblem("That didn’t save. Try again.");
      }
    });
  return (
    <EventSheet title="Recording" onClose={onClose}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Link" error={problem} hint="Everyone who can see the event can watch it, there and wherever you’ve put the event.">
          <Input value={link} onChange={(e) => setLink(e.target.value)} type="url" inputMode="url" autoCapitalize="none" maxLength={500} autoComplete="off" autoFocus />
        </Field>
        <Button type="submit" size="lg" className={bigButton} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </form>
    </EventSheet>
  );
}

function Cancel({ event, mail, guests, busy, failed, onClose, onCancel }: { event: Event; mail: Mail; guests: Person[]; busy: boolean; failed: boolean; onClose: () => void; onCancel: (note: string) => void }) {
  const [note, setNote] = useState("");
  const all: Answer[] = ["yes", "maybe", "wait"];
  const to = mail.on ? reached(guests, all) : [];
  const ring = mail.on ? missed(guests, all) : guests.filter((g) => g.confirmed && g.answer !== "no");
  return (
    <EventSheet title={`Cancel ${event.title}?`} onClose={onClose}>
      <Field label="What do you want to say?">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} className="min-h-[92px]" />
      </Field>
      <p className={B}>
        The page stays up and says it’s cancelled.{to.length > 0 && ` ${some(to)} ${to.length === 1 ? "gets" : "get"} an email.`}
        {ring.length > 0 && ` Nobody emails ${some(ring)}, so tell them yourself.`} {guests.some((g) => g.invited) && "People who haven’t answered get no email. "}It can’t be undone.
      </p>
      {failed && <Problem>That didn’t work. Try again.</Problem>}
      <div className="grid gap-2">
        <Button variant="destructive" size="lg" className={bigButton} disabled={busy} onClick={() => onCancel(note)}>
          {to.length > 0 ? `Cancel and tell ${persons(to.length)}` : "Cancel the event"}
        </Button>
        <Button variant="secondary" size="lg" className={bigButton} onClick={onClose}>
          Keep it
        </Button>
      </div>
    </EventSheet>
  );
}
