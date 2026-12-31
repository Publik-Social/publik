"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { inviteAction } from "@/app/events/actions";
import { B, bigButton, EventSheet, Field, Problem } from "@/components/events/parts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const list = (names: string[]) => new Intl.ListFormat("en-GB").format(names.length > 6 ? [...names.slice(0, 5), `${names.length - 5} more`] : names);

/** "Invite by email": the addresses, a message if she wants one, and Send. `mail` opens her own mail program instead. */
export function InviteByEmail({ id, mail, className }: { id: string; mail: string; className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<{ at: "to" | "all"; words: string } | null>(null);
  const [done, setDone] = useState<{ sent: number; already: string[]; stopped: string[] } | null>(null);
  const [busy, start] = useTransition();

  const send = () =>
    start(async () => {
      setProblem(null);
      try {
        const result = await inviteAction(id, { to, text });
        if ("sent" in result) {
          setDone(result);
          setTo("");
          setText("");
          return router.refresh();
        }
        const say = {
          none: "Write at least one address.",
          bad: "which" in result ? `Check ${list(result.which)}. Nothing is sent yet.` : "",
          day: "left" in result ? (result.left === 0 ? "You’ve sent 100 invitations today. Send the rest tomorrow." : `You can send ${result.left} more today, 100 in a day.`) : "",
          month: "left" in result ? `You have ${result.left} ${result.left === 1 ? "email" : "emails"} left this month.` : "",
          off: "Email isn’t connected any more.",
          closed: "This event doesn’t take answers any more.",
        }[result.problem];
        setProblem({ at: result.problem === "off" || result.problem === "closed" ? "all" : "to", words: say });
      } catch {
        setProblem({ at: "all", words: "That didn’t send. What you wrote is still here, so try again." });
      }
    });

  const close = () => {
    setOpen(false);
    setDone(null);
    setProblem(null);
  };

  return (
    <>
      <Button variant="secondary" size="lg" className={className} onClick={() => setOpen(true)}>
        Write
      </Button>
      {open && done && (
        <EventSheet title={done.sent > 0 ? "They’re on their way" : "Nothing to send"} onClose={close}>
          <div className={`${B} grid gap-2 break-words`} role="status">
            {done.sent > 0 && <p>{done.sent === 1 ? "1 invitation." : `${done.sent} invitations.`} You see who has answered in the guest list.</p>}
            {done.already.length > 0 && <p>On the list already: {list(done.already)}.</p>}
            {done.stopped.length > 0 && <p>Asked for no more invitations: {list(done.stopped)}.</p>}
          </div>
          <Button size="lg" className={bigButton} onClick={close}>
            Done
          </Button>
        </EventSheet>
      )}
      {open && !done && (
        <EventSheet title="Invite by email" onClose={close}>
          <Field label="Email addresses" hint="One on each line. Only people you know." error={problem?.at === "to" ? problem.words : null}>
            <Textarea value={to} onChange={(e) => setTo(e.target.value)} inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20_000} className="min-h-[116px]" autoFocus />
          </Field>
          <Field label="Your message, if you want one" hint="They see it just as you write it. If it’s empty, they only see the event.">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} className="field-sizing-content min-h-[116px]" />
          </Field>
          {problem?.at === "all" && <Problem>{problem.words}</Problem>}
          <Button size="lg" className={bigButton} disabled={busy} onClick={send}>
            {busy ? "Sending…" : "Send"}
          </Button>
          <a href={mail} className="justify-self-center text-[14px] text-muted-foreground underline underline-offset-[3px]">
            Write in your own email instead
          </a>
        </EventSheet>
      )}
    </>
  );
}
