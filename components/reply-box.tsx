"use client";

import { useState, useTransition } from "react";
import { replyAction, replyDirectAction } from "@/app/actions";

const MAX = 5000; // mirrors lib/reply REPLY_MAX (server enforces it)

/**
 * Compact reply composer under a stream post. The reply becomes her note
 * (on her profile too) and goes to her followers and the author.
 * With `directItemId` it answers a direct message instead: only that person
 * gets it, and it is never one of her posts (lib/direct).
 */
export function ReplyBox({
  objectUri,
  directItemId,
  handle,
  onDone,
  placeholder = "Write your reply",
  submitLabel = "Reply",
  autoFocus = true,
  showAudience = true,
}: {
  objectUri: string;
  /** inbox_items.id of the direct message being answered (private answer) */
  directItemId?: string;
  /** who is being answered, e.g. "@kevin@cyberplace.social" */
  handle: string | null;
  onDone: (result: { delivered: boolean }) => void;
  placeholder?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  /** the "Only @x will see this" line (a chat already says who it's with) */
  showAudience?: boolean;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const left = MAX - text.length;

  const send = () => {
    if (!text.trim() || left < 0 || pending) return;
    setError(null);
    startTransition(async () => {
      const r = await (directItemId ? replyDirectAction(directItemId, text) : replyAction(objectUri, text)).catch(() => ({ ok: false, error: "network" }) as { ok: boolean; error?: string; delivered?: boolean });
      if (r.ok) {
        setText("");
        onDone({ delivered: Boolean(r.delivered) });
      } else {
        setError(
          r.error === "no-author"
            ? "Couldn't find who wrote this — try again later."
            : r.error === "unknown-post" || r.error === "unknown-message"
              ? "This post isn't available any more."
              : "Couldn't send — try again.",
        );
      }
    });
  };

  return (
    <form
      className="mt-2 rounded-2xl bg-muted/40 p-2.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-primary/60"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {handle && showAudience && (
        <p className="px-1 pb-1 text-[13px] text-muted-foreground">
          {directItemId ? "Only " : "Replying to "}
          <span className="font-medium text-highlight">{handle}</span>
          {directItemId && " will see this"}
        </p>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus={autoFocus}
        rows={2}
        placeholder={placeholder}
        aria-label={placeholder}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            send();
          }
          if (e.key === "Escape" && !text) onDone({ delivered: true });
        }}
        className="block max-h-48 min-h-[2.75rem] w-full resize-y bg-transparent px-1 text-[16px] leading-[22px] outline-none placeholder:font-serif placeholder:text-[16px] placeholder:text-muted-foreground placeholder:italic sm:text-[15px]"
      />
      <div className="mt-1 flex items-center justify-end gap-2">
        {error && <span className="mr-auto px-1 text-[13px] font-medium text-destructive">{error}</span>}
        {left < 200 && (
          <span className={`text-[13px] tabular-nums ${left < 0 ? "text-destructive" : "text-muted-foreground"}`}>{left}</span>
        )}
        <span className="hidden text-[12px] text-muted-foreground sm:inline">⌘↵</span>
        <button
          type="submit"
          disabled={pending || !text.trim() || left < 0}
          className="rounded-lg bg-primary px-3.5 py-1.5 text-[13.5px] font-medium text-primary-foreground transition-opacity hover:bg-primary/90 disabled:opacity-50"
        >
          {pending ? "Sending…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
