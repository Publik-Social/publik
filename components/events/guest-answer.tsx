"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { guestAnswerAction } from "@/app/events/actions";
import { bigButton, EventSheet, Field, HowMany, Pick, Problem, S } from "@/components/events/parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Answer } from "@/lib/events/guests";

type Mine = { token: string; name: string; answer: Answer; people: number; message: string; confirmed: boolean; /** she invited them, and they haven't answered */ invited: boolean };

/** The buttons on a guest's own page: the Yes that puts them on the list, or what they may want after it. */
export function GuestAnswer({
  slug,
  guest,
  host,
  left,
  places,
  reminder,
  calendar,
  change,
}: {
  slug: string;
  guest: Mine;
  host: string;
  /** places left, their own included */
  left: number | null;
  places: number | null;
  reminder: string | null;
  /** the event as a file for their calendar, with the address */
  calendar: string;
  /** "no": they came from "Can't come after all" */
  change: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(change != null && guest.confirmed);
  const [answer, setAnswer] = useState<Answer>(change === "no" ? "no" : guest.answer);
  const [people, setPeople] = useState(guest.people);
  const [name, setName] = useState("");
  const [message, setMessage] = useState(guest.message);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const full = left === 0;

  const save = (input: { answer: Answer; people: number; message?: string; name?: string }) =>
    start(async () => {
      setProblem(null);
      try {
        const done = await guestAnswerAction(slug, guest.token, input);
        if ("ok" in done) {
          setOpen(false);
          if (change != null) router.replace(`/events/${slug}/${guest.token}`);
          else router.refresh();
        } else if (done.error === "few") setProblem(`There ${done.left === 1 ? "is 1 place" : `are ${done.left} places`} left. Bring fewer people, or say maybe.`);
        else if (done.error === "full") {
          setProblem(places ? `All ${places} places are taken now.` : "The places are taken now.");
          router.refresh();
        } else if (done.error === "name") setProblem("Write your name.");
        else setProblem(done.error === "closed" ? "This event doesn’t take answers any more." : "This link doesn’t work any more. Answer again on the event’s page.");
      } catch {
        setProblem("That didn’t go through. Try again.");
      }
    });

  const change_ = () => {
    setAnswer(guest.answer);
    setPeople(guest.people);
    setProblem(null);
    setOpen(true);
  };
  const pick = (next: Answer, words: string, variant: "default" | "secondary" = "secondary") => (
    <Button
      variant={variant}
      size="lg"
      className={bigButton}
      onClick={() => {
        setAnswer(next);
        setProblem(null);
        setOpen(true);
      }}
    >
      {words}
    </Button>
  );
  const changeButton = (
    <Button variant="secondary" size="lg" className={bigButton} onClick={change_}>
      Change my answer
    </Button>
  );
  const main = (words: string, input: { answer: Answer; people: number }) => (
    <Button size="lg" className={bigButton} disabled={busy} onClick={() => save(input)}>
      {busy ? "One moment…" : words}
    </Button>
  );
  const yes = guest.people > 1 ? `Yes, ${guest.people} of us are coming` : "Yes, I’m coming";
  const wantsIn = guest.answer === "yes" || guest.answer === "wait";

  return (
    <>
      <div className="mt-6 grid gap-2">
        {guest.invited ? (
          <>
            {full ? pick("wait", "Tell me if there’s room", "default") : pick("yes", "I’m coming", "default")}
            <div className="grid grid-cols-2 gap-2">
              {pick("maybe", "Maybe")}
              {pick("no", "Can’t come")}
            </div>
          </>
        ) : !guest.confirmed && full && guest.answer === "yes" ? (
          main("The places are taken. Tell me if there’s room", { answer: "wait", people: guest.people })
        ) : !guest.confirmed ? (
          main(guest.answer === "yes" ? yes : guest.answer === "maybe" ? "Yes, I might come" : "Yes, tell me if there’s room", { answer: guest.answer, people: guest.people })
        ) : guest.answer === "yes" ? (
          <a href={calendar} className={buttonVariants({ size: "lg", className: bigButton })}>
            Add to my calendar
          </a>
        ) : full ? (
          guest.answer !== "wait" && main("Tell me if there’s room", { answer: "wait", people: guest.people })
        ) : (
          main(wantsIn ? yes : "I’m coming", { answer: "yes", people: guest.people })
        )}
        {!guest.invited && changeButton}
        {problem && !open && <Problem>{problem}</Problem>}
        {reminder && <p className={`${S} text-center`}>{reminder}</p>}
      </div>
      {open && (
        <EventSheet title={guest.invited ? "Your answer" : "Change my answer"} onClose={() => setOpen(false)}>
          {!guest.name && (
            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" autoFocus />
            </Field>
          )}
          <Pick<Answer>
            name="Can you come?"
            options={[
              // someone who is in keeps their yes when it's full
              full ? ["wait", "If there’s room"] : ["yes", "Coming"],
              ["maybe", "Maybe"],
              ["no", "Can’t come"],
            ]}
            value={full && answer === "yes" ? "wait" : !full && answer === "wait" ? "yes" : answer}
            onChange={setAnswer}
          />
          {(answer === "yes" || answer === "wait") && <HowMany value={people} onChange={setPeople} />}
          <Field label={`Message to ${host}, if you like`}>
            <Input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} />
          </Field>
          {problem && <Problem>{problem}</Problem>}
          <Button size="lg" className={bigButton} disabled={busy} onClick={() => save({ answer: full && answer === "yes" ? "wait" : !full && answer === "wait" ? "yes" : answer, people, message, name })}>
            {busy ? "Saving…" : guest.invited ? "Send my answer" : "Save my answer"}
          </Button>
        </EventSheet>
      )}
    </>
  );
}
