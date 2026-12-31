"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { answerEventAction } from "@/app/events/actions";
import { B, bigButton, EventSheet, Field, HowMany, Problem, S } from "@/components/events/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Answer, Answered } from "@/lib/events/guests";

type Step = "form" | "sent" | "unsent" | "told";
type Fault = Extract<Answered, { error: string }>;

const TITLES: Record<Answer, string> = { yes: "Who’s coming?", maybe: "Who’s asking?", no: "Tell them you can’t come", wait: "Who’s asking?" };

/**
 * The answers on an event's page, for someone without an account. The form
 * opens over the page and keeps what's typed when it's closed. With email the
 * answer counts once they've pressed Yes behind the link that is sent to them.
 */
export function Answering({ slug, host, left, byEmail, forgetDays, inCard = false }: { slug: string; host: string; left: number | null; /** their link comes by email */ byEmail: boolean; forgetDays: number; /** in an essay or a group: one button, and the form over the whole page */ inCard?: boolean }) {
  const router = useRouter();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [step, setStep] = useState<Step>("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [people, setPeople] = useState(1);
  const [message, setMessage] = useState("");
  const [fault, setFault] = useState<Fault | { error: "failed" } | null>(null);
  const [again, setAgain] = useState(false);
  const [about, setAbout] = useState(false);
  const [busy, start] = useTransition();
  const full = left === 0;

  const open = (next: Answer) => {
    setAnswer(next);
    setStep("form");
    setFault(null);
    setAgain(false);
  };
  const send = (repeat = false) =>
    start(async () => {
      setFault(null);
      try {
        const done = await answerEventAction(slug, { answer: answer!, name, email, people, message });
        if ("error" in done) {
          setStep("form");
          setFault(done);
        } else if (done.ok === "page") router.push(done.href);
        else {
          setStep(done.ok);
          if (repeat) setAgain(true);
        }
      } catch {
        setFault({ error: "failed" });
      }
    });

  const problem = fault && {
    closed: "This event doesn’t take answers any more.",
    name: "Write your name.",
    email: "Check the email address. It should look like name@example.org.",
    nomail: "Email to that address doesn’t arrive. Check the part after the @.",
    wait: "Too many answers at once. Try again in an hour.",
    full: "The last places have just been taken.",
    few: `There ${"left" in fault && fault.left === 1 ? "is 1 place" : `are ${"left" in fault ? fault.left : 0} places`} left. Bring fewer people, or say maybe.`,
    failed: "That didn’t send. What you wrote is still here, so try again.",
  }[fault.error];
  const inField = (field: string) => (fault?.error === field || (field === "email" && fault?.error === "nomail") ? problem : null);

  const sheets = (
    <>
      {answer && step === "form" && (
        <EventSheet title={answer === "no" ? `Tell ${host} you can’t come` : TITLES[answer]} onClose={() => setAnswer(null)}>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <Field label="Name" error={inField("name")}>
              <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} aria-invalid={fault?.error === "name" || undefined} />
            </Field>
            {answer !== "no" && (
              <Field label={byEmail ? "Email" : "Email, if you like"} error={inField("email")}>
                <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" maxLength={254} aria-invalid={inField("email") ? true : undefined} />
              </Field>
            )}
            {(answer === "yes" || answer === "wait") && (
              <HowMany
                value={people}
                onChange={(n) => {
                  setPeople(n);
                  setFault(null);
                }}
              />
            )}
            <Field label={`Message to ${host}, if you like`}>
              <Input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} />
            </Field>
            {problem && !inField("name") && !inField("email") && <Problem>{problem}</Problem>}
            <Button type="submit" size="lg" className={bigButton} disabled={busy}>
              {busy ? "Sending…" : "Send my answer"}
            </Button>
            <p className={`${S} text-center`}>
              Only {host} sees this.{" "}
              <button type="button" aria-expanded={about} onClick={() => setAbout(!about)} className="underline underline-offset-[3px]">
                How it’s used
              </button>
            </p>
            {about && (
              <p className={S}>
                {answer === "no"
                  ? `${host} gets your name and message, to know who’s coming. The message is deleted ${forgetDays} days after the event.`
                  : `${host} gets your name, email and message, to know who’s coming and to reach you about this event, and nothing else. Your email and message are deleted ${forgetDays} days after it.`}
              </p>
            )}
          </form>
        </EventSheet>
      )}
      {answer && step === "sent" && (
        <EventSheet title="Check your email" onClose={() => setAnswer(null)}>
          <p className={B} role="status">
            {again ? "We’ve sent it again" : "We’ve sent a link"} to {email.trim()}. Open it and press Yes, and {answer === "yes" ? "you’re on the list" : `${host} has your answer`}.
          </p>
          {fault && <Problem>{problem}</Problem>}
          {again ? (
            <p className={S}>Nothing there? Look in spam. {host} can also see your answer, and count you in.</p>
          ) : (
            <Button variant="secondary" size="lg" className={bigButton} disabled={busy} onClick={() => send(true)}>
              {busy ? "Sending…" : "Send it again"}
            </Button>
          )}
          <Button variant="secondary" size="lg" className={bigButton} onClick={() => setStep("form")}>
            Change the email address
          </Button>
        </EventSheet>
      )}
      {answer && step === "unsent" && (
        <EventSheet title={`${host} has your answer`} onClose={() => setAnswer(null)}>
          <p className={B} role="status">
            The email to {email.trim()} couldn’t be sent just now. {host} sees your answer and can count you in, or you can try once more.
          </p>
          <Button size="lg" className={bigButton} disabled={busy} onClick={() => send()}>
            {busy ? "Sending…" : "Try again"}
          </Button>
        </EventSheet>
      )}
      {answer && step === "told" && (
        <EventSheet title={`Thanks for telling ${host}`} onClose={() => setAnswer(null)}>
          <p className={B} role="status">
            You don’t need to do anything else.
          </p>
          <Button variant="secondary" size="lg" className={bigButton} onClick={() => setAnswer(null)}>
            Done
          </Button>
        </EventSheet>
      )}
    </>
  );

  return (
    <>
      <div className={`grid gap-2 ${inCard ? "mt-4" : "mt-6"}`}>
        {full ? (
          <Button size="lg" className={bigButton} onClick={() => open("wait")}>
            Tell me if there’s room
          </Button>
        ) : (
          <>
            <Button size="lg" className={bigButton} onClick={() => open("yes")}>
              I’m coming
            </Button>
            {!inCard && <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="lg" className="h-12" onClick={() => open("maybe")}>
                Maybe
              </Button>
              <Button variant="secondary" size="lg" className="h-12" onClick={() => open("no")}>
                Can’t come
              </Button>
            </div>}
          </>
        )}
        <p className={`${S} text-center`}>
          {left ? `${left.toLocaleString("en-GB")} ${left === 1 ? "place" : "places"} left. ` : ""}You don’t need an account.
        </p>
      </div>

      {inCard ? answer && createPortal(sheets, document.body) : sheets}
    </>
  );
}
