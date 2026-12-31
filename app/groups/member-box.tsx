"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteMyPostAction, writeInGroupAction, type Wrote } from "@/app/groups/by-email-actions";
import { ReplyMark } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { NOTE_CLASS } from "@/lib/short-note";

const PROBLEMS: Partial<Record<Wrote, string>> = {
  often: "That’s a lot in an hour. Try again in a while.",
  refused: "That didn’t go. Reload the page and see if the conversation is still there.",
  out: "You’ve been signed out. Copy what you wrote, then reload the page and sign in again.",
};
const FAILED = "That didn’t work. Check your connection and try again.";

/** Where a member who joined with an email writes: a new conversation, or an answer to `answers`. */
export function MemberBox({ groupId, answers = null, audience, host, onDone }: { groupId: string; answers?: string | null; /** who reads it */ audience: string; host: string; onDone?: () => void }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const send = () =>
    start(async () => {
      setNote(null);
      const done = await writeInGroupAction(groupId, text, answers).catch(() => null);
      if (done === "empty") return;
      if (done === "shared" || done === "waiting") {
        setText("");
        router.refresh();
        if (done === "shared") onDone?.();
        // a new conversation shows up right below, with the same words
        else if (answers) setNote({ text: `Sent. ${host} reads a new member’s first post before it’s shared.`, bad: false });
        return;
      }
      setNote({ text: (done && PROBLEMS[done]) || FAILED, bad: true });
    });

  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <Textarea
        aria-label={answers ? "Your answer" : "Write to the group"}
        placeholder={answers ? "Write your answer" : "Write to the group…"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={5000}
        rows={answers ? 2 : 3}
        autoFocus={answers != null}
        className={`${NOTE_CLASS} placeholder:italic`}
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">{audience}</p>
        <Button type="submit" size={answers ? "sm" : "default"} disabled={pending || !text.trim()}>
          {pending ? "Sending…" : answers ? "Reply" : "Post"}
        </Button>
      </div>
      {note && (
        <p role={note.bad ? "alert" : "status"} className={`text-[13.5px] ${note.bad ? "font-medium text-destructive" : "text-ink-2"}`}>
          {note.text}
        </p>
      )}
    </form>
  );
}

const quiet = "flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-tile hover:text-highlight";

/** Under each post, for such a member: Reply, and Delete on their own. */
export function MemberPostActions({ groupId, postId, mine, canReply = true, audience, host }: { groupId: string; postId: string; mine: boolean; canReply?: boolean; audience: string; host: string }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <div className="mt-2 -ml-2 flex flex-wrap items-center gap-1">
        {canReply && (
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={quiet}>
            <ReplyMark className="size-[17px]" strokeWidth={1.5} />
            Reply
          </button>
        )}
        {mine && !asking && (
          <button type="button" onClick={() => setAsking(true)} className={quiet}>
            Delete
          </button>
        )}
        {asking && (
          <>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const gone = await deleteMyPostAction(groupId, postId).catch(() => false);
                  setFailed(!gone);
                  if (gone) router.refresh();
                })
              }
            >
              {pending ? "Deleting…" : "Delete for everyone"}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setAsking(false)}>
              Keep it
            </Button>
          </>
        )}
      </div>
      {failed && (
        <p role="alert" className="text-[13px] font-medium text-destructive">
          {FAILED}
        </p>
      )}
      {open && (
        <div className="mt-2">
          <MemberBox groupId={groupId} answers={postId} audience={audience} host={host} onDone={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
