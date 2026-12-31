"use client";

import { useState, useTransition } from "react";
import { LikeMark } from "@/components/icons";
import { toggleLikeAction } from "@/app/actions";

/**
 * Like (the arched heart) for a post in the stream. Optimistic: fills at once, reverts if
 * the Like couldn't be sent. Shows only HER like state — no counts.
 */
export function LikeButton({
  objectUri,
  initialLiked,
  count = null,
}: {
  objectUri: string;
  initialLiked: boolean;
  /** their server's count when the post arrived; her own toggle moves it by one */
  count?: number | null;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  // their count when it arrived, moved by her own toggle; zero stays quiet
  const shown = count == null ? 0 : Math.max(0, count + (liked ? 1 : 0) - (initialLiked ? 1 : 0));
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={liked ? "Unlike" : "Like"}
      title={failed ? "Couldn't reach their server — try again" : liked ? "Unlike" : "Like"}
      disabled={pending}
      onClick={(e) => {
        e.stopPropagation();
        const next = !liked;
        setLiked(next);
        setFailed(false);
        startTransition(async () => {
          const result = await toggleLikeAction(objectUri, next).catch(() => ({ liked: !next, ok: false }));
          setLiked(result.liked);
          if (!result.ok) setFailed(true);
        });
      }}
      className={`group/like flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13.5px] transition-colors ${
        liked ? "text-highlight" : failed ? "text-destructive" : "text-muted-foreground hover:bg-tile hover:text-highlight"
      }`}
    >
      <LikeMark className="size-[18px] transition-transform group-active/like:scale-125" strokeWidth={1.5} fill={liked ? "currentColor" : "none"} />
      {failed ? <span>Not sent</span> : shown > 0 && <span className="tabular-nums">{shown}</span>}
    </button>
  );
}
