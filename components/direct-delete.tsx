"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteConversationAction, deleteDirectAction } from "@/app/actions";
import { buttonVariants } from "@/components/ui/button";

type Result = { ok: boolean; error?: "unreachable" };
type Problem = "unreachable" | "failed" | null;

/** Delete, asked once more. When the other server can't be reached, offers to delete it here alone. */
function Confirm({ question, firstName, run, onDone, onCancel }: { question: string; firstName: string; run: (hereOnly: boolean) => Promise<Result>; onDone: () => void; onCancel: () => void }) {
  const [problem, setProblem] = useState<Problem>(null);
  const [pending, startTransition] = useTransition();
  const act = () => {
    const hereOnly = problem === "unreachable";
    setProblem(null);
    startTransition(async () => {
      const r = await run(hereOnly).catch((): Result => ({ ok: false }));
      if (r.ok) onDone();
      else setProblem(r.error ?? "failed");
    });
  };
  return (
    <div role="group" aria-label="Delete" className="flex flex-wrap items-center gap-2">
      <p role={problem ? "alert" : undefined} className="mr-auto min-w-0 text-[13.5px] text-muted-foreground">
        {problem === "unreachable"
          ? `${firstName}’s server didn’t answer, so nothing is deleted yet. Try later, or delete it only here.`
          : problem === "failed"
            ? "That didn’t work. Try again."
            : question}
      </p>
      <button type="button" disabled={pending} onClick={onCancel} className={buttonVariants({ size: "sm", variant: "secondary" })}>
        Cancel
      </button>
      <button type="button" autoFocus disabled={pending} onClick={act} className={buttonVariants({ size: "sm", variant: "destructive" })}>
        {pending ? "Deleting…" : problem === "unreachable" ? "Delete only here" : "Delete"}
      </button>
    </div>
  );
}

/** A message with its Delete: shown on hover or keyboard focus, and always where there is no mouse. */
export function DeletableMessage({ id, from, firstName, delivered, children }: { id: string; from: "me" | "them"; firstName: string; delivered: boolean; children: ReactNode }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const mine = from === "me";
  return (
    <div className={`group flex max-w-full min-w-0 flex-col gap-1.5 ${mine ? "items-end" : "items-start"}`}>
      <div className={`flex max-w-full min-w-0 items-center gap-1 ${mine ? "flex-row-reverse" : ""}`}>
        {children}
        <button
          type="button"
          aria-label="Delete message"
          title="Delete message"
          aria-expanded={asking}
          onClick={() => setAsking((v) => !v)}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground/70 transition hover:bg-muted hover:text-foreground focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
        >
          <Trash2 className="size-[15px]" strokeWidth={1.7} />
        </button>
      </div>
      {asking && (
        <div className="max-w-full rounded-xl bg-muted/60 px-3 py-2">
          <Confirm
            question={!mine ? `Delete this here? ${firstName} still has it.` : delivered ? `Delete this for you and ${firstName}?` : "Delete this message?"}
            firstName={firstName}
            run={(hereOnly) => deleteDirectAction(from, id, hereOnly)}
            onDone={() => router.refresh()}
            onCancel={() => setAsking(false)}
          />
        </div>
      )}
    </div>
  );
}

/** Delete the whole conversation, from its header. The question takes the row under it. */
export function DeleteConversation({ actorUri, firstName, hasMine }: { actorUri: string; firstName: string; hasMine: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Delete conversation"
        title="Delete conversation"
        aria-expanded={asking}
        onClick={() => setAsking((v) => !v)}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Trash2 className="size-4" strokeWidth={1.7} />
      </button>
      {asking && (
        <div className="w-full basis-full border-t pt-3">
          <Confirm
            question={hasMine ? `Delete the conversation? What you wrote is deleted for ${firstName} too.` : `Delete the conversation? ${firstName} still has it.`}
            firstName={firstName}
            run={(hereOnly) => deleteConversationAction(actorUri, hereOnly)}
            onDone={() => router.replace("/inbox")}
            onCancel={() => setAsking(false)}
          />
        </div>
      )}
    </>
  );
}
