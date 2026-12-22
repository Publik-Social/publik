"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Play } from "lucide-react";
import { replyAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { pause, seek, usePlayer, type Track } from "@/lib/player";
import { formatTime } from "@/lib/time-code";

export type ReplyTarget = { uri: string; /** first name of whoever made it */ name: string };

const MAX = 4900; // lib/reply's limit, less the time in front

/**
 * Reply to an episode, at the moment she is at. The episode pauses and the
 * time comes along as plain text in front of her words ("12:40 My
 * grandmother…"), so nothing is lost in apps that know nothing about it.
 */
export function ReplyAtButton({ target, track, plain = false, pill = false }: { target: ReplyTarget; track: Track; /** just "Reply", about no moment */ plain?: boolean; /** in the phone's pill */ pill?: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const now = usePlayer((s) => (s.track?.key === track.key && !s.ended ? Math.floor(s.time) : 0));
  const [at, setAt] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const moment = !plain && now >= 1;

  const open = () => {
    pause();
    setAt(moment ? now : null);
    setError(null);
    setNotice(null);
    dialog.current?.showModal();
  };
  const back = () => {
    const to = Math.max(0, (at ?? 0) - 5);
    setAt(to);
    seek(to);
  };
  const send = () => {
    if (!text.trim() || pending) return;
    setError(null);
    start(async () => {
      const r = await replyAction(target.uri, at == null ? text : `${formatTime(at)} ${text.trim()}`).catch(() => ({ ok: false, error: "network", delivered: false }));
      if (!r.ok) return setError(r.error === "unknown-post" ? "This episode isn’t available any more." : "Couldn’t send it. Try again.");
      setText("");
      dialog.current?.close();
      setNotice(r.delivered ? null : "Saved on your page, but their server didn’t answer. Retry from there.");
      router.refresh();
    });
  };

  return (
    <>
      {pill ? (
        <button type="button" onClick={open} className="flex h-10 min-w-0 items-center gap-2.5 rounded-[13px] pr-1 pl-2">
          <span className="truncate font-serif text-[17px] text-muted-foreground italic">Reply to {target.name}</span>
          {moment && <span className="shrink-0 rounded-[9px] bg-tile px-2.5 py-1.5 text-[13.5px] font-medium text-highlight tabular-nums">at {formatTime(now)}</span>}
        </button>
      ) : (
        <Button type="button" size={plain ? "default" : "lg"} variant="secondary" className="tabular-nums" onClick={open}>
          {moment ? `Reply at ${formatTime(now)}` : "Reply"}
        </Button>
      )}
      {notice && <span role="status" className="text-[13px] font-medium text-destructive">{notice}</span>}
      <dialog
        ref={dialog}
        aria-label={`Reply to ${target.name}`}
        onClick={(e) => e.target === dialog.current && !pending && dialog.current.close()}
        className="m-auto w-[min(94vw,520px)] rounded-(--r-panel) bg-background p-0 text-foreground shadow-2xl ring-1 ring-border backdrop:bg-black/40 max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <h2 className="font-serif text-[23px] tracking-[-0.015em]">Reply to {target.name}</h2>
          {at != null ? (
            <div className="mt-3 flex items-center gap-2">
              <span className="mr-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-tile px-3 font-mono text-[15px] font-medium text-highlight tabular-nums">
                <Play className="size-3 fill-current" strokeWidth={0} aria-hidden />
                {formatTime(at)}
              </span>
              <Button type="button" variant="secondary" className="px-3" onClick={back}>
                Back 5 s
              </Button>
              <Button type="button" variant="secondary" className="px-3" onClick={() => setAt(null)}>
                No time
              </Button>
            </div>
          ) : (
            moment && (
              <Button type="button" variant="secondary" className="mt-3 tabular-nums" onClick={() => setAt(now)}>
                Add the time, {formatTime(now)}
              </Button>
            )
          )}
          <textarea
            autoFocus
            value={text}
            rows={4}
            maxLength={MAX}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
            aria-label="Your reply"
            placeholder="Write your reply"
            className={`${fieldClass} mt-3 field-sizing-content max-h-[40vh] min-h-[120px] resize-none px-3.5 py-3 font-serif text-[19px]! leading-[1.36]! placeholder:italic`}
          />
          {error && <p role="alert" className="mt-2 text-[13.5px] font-medium text-destructive">{error}</p>}
          <Button type="submit" size="lg" disabled={pending || !text.trim()} className="mt-3.5 w-full">
            {pending ? "Sending…" : "Reply"}
          </Button>
        </form>
      </dialog>
    </>
  );
}
