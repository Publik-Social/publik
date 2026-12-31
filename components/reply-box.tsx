"use client";

import { useState, useTransition } from "react";
import { Lock, Users } from "lucide-react";
import { replyAudience, type AudienceGroup } from "@/lib/group-audience";
import { replyAction, sendDirectAction } from "@/app/actions";
import { AddPhotos, PhotoRows, useMessagePhotos } from "@/components/message-photos";
import { buttonVariants } from "@/components/ui/button";
import { fieldShellClass } from "@/components/ui/input";

const MAX = 5000; // mirrors lib/reply REPLY_MAX (server enforces it)

/**
 * Compact reply composer under a stream post. The reply becomes her note
 * (on her profile too) and goes to her followers and the author.
 * With `directTo` it is a direct message to that person instead: only they
 * get it, and it is never one of her posts (lib/direct).
 */
export function ReplyBox({
  objectUri,
  directTo,
  handle,
  onDone,
  placeholder = "Write your reply",
  submitLabel = "Reply",
  autoFocus = true,
  showAudience = true,
  group = null,
  writer = null,
  photos: takesPhotos = false,
}: {
  /** the post came through a group she's in: the reply goes back through it, and the box says who sees it */
  group?: (AudienceGroup & { actorUri: string }) | null;
  /** in a group: who wrote the post, to answer them alone instead (a direct message) */
  writer?: { uri: string; name: string } | null;
  objectUri: string;
  /** a direct message can carry photos */
  photos?: boolean;
  /** the person (actor address) a direct message goes to */
  directTo?: string;
  /** who is being answered, e.g. "@ada@mastodon.social" */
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
  const photos = useMessagePhotos();
  const left = MAX - text.length;
  const empty = !text.trim() && photos.list.length === 0;
  const [onlyWriter, setOnlyWriter] = useState(false);
  const inGroup = group != null && !onlyWriter;
  const to = onlyWriter && writer ? writer.uri : directTo;

  const send = () => {
    if (empty || !photos.ready || left < 0 || pending) return;
    setError(null);
    startTransition(async () => {
      const r = await (to ? sendDirectAction(to, text, photos.sending()) : replyAction(objectUri, text, group?.actorUri)).catch(() => ({ ok: false, error: "network" }) as { ok: boolean; error?: string; delivered?: boolean });
      if (r.ok) {
        setText("");
        photos.clear();
        onDone({ delivered: Boolean(r.delivered) });
      } else {
        setError(
          r.error === "no-author"
            ? "Couldn't find who wrote this — try again later."
            : r.error === "left-group"
              ? "You\u2019re not in that group any more."
            : r.error === "unknown-post" || r.error === "unknown-message"
              ? "This post isn't available any more."
              : r.error === "hidden"
                ? "You've muted or blocked them. Undo that in Settings first."
                : r.error === "unreachable"
                  ? "Their app doesn't take private messages from here."
                  : r.error === "photos"
                    ? "Those photos aren't here any more. Add them again."
              : "Couldn't send — try again.",
        );
      }
    });
  };

  return (
    <form
      className={`mt-2 ${fieldShellClass} rounded-xl`}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {inGroup ? (
        <p className="mx-2 mt-2 flex items-start gap-2 rounded-lg bg-warm px-3 py-2 text-[13px] leading-[1.45] text-ink-2">
          {group.private ? <Lock className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} /> : <Users className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />}
          <span>{replyAudience(group)}</span>
        </p>
      ) : onlyWriter && writer ? (
        <p className="px-3.5 pt-2.5 text-[13px] text-muted-foreground">
          Only <span className="font-medium text-highlight">{writer.name}</span> will see this, as a direct message
        </p>
      ) : handle && showAudience && (
        <p className="px-3.5 pt-2.5 text-[13px] text-muted-foreground">
          {directTo ? "Only " : "Replying to "}
          <span className="font-medium text-highlight">{handle}</span>
          {directTo && " will see this"}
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
          if (e.key === "Escape" && empty) onDone({ delivered: true });
        }}
        className="block field-sizing-content max-h-48 min-h-[3.25rem] w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1 text-[16px] leading-[22px] outline-none placeholder:font-serif placeholder:text-[16.5px] placeholder:text-muted-foreground placeholder:italic sm:text-[15px]"
      />
      {takesPhotos && <PhotoRows photos={photos} disabled={pending} />}
      <div className="flex items-center justify-end gap-2.5 px-2 pb-2">
        {takesPhotos && <AddPhotos photos={photos} disabled={pending} />}
        {(error ?? photos.problem) && <span role="alert" className="mr-auto px-1.5 text-[13px] font-medium text-destructive">{error ?? photos.problem}</span>}
        {!error && group && writer && (
          <button type="button" onClick={() => setOnlyWriter((v) => !v)} className="mr-auto px-1.5 text-left text-[13px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            {onlyWriter ? `Reply in ${group.name || "the group"} instead` : `Reply to ${writer.name} only instead`}
          </button>
        )}
        {left < 200 && (
          <span className={`text-[13px] tabular-nums ${left < 0 ? "text-destructive" : "text-muted-foreground"}`}>{left}</span>
        )}
        <span className="hidden text-[12px] text-muted-foreground sm:inline">⌘↵</span>
        <button
          type="submit"
          disabled={pending || empty || !photos.ready || left < 0}
          className={buttonVariants({ size: "sm" })}
        >
          {pending ? "Sending…" : photos.uploading ? "Uploading…" : inGroup ? "Reply in group" : submitLabel}
        </button>
      </div>
    </form>
  );
}
