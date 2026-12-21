"use client";

import { useState, useTransition } from "react";
import { toggleFollowAction } from "@/app/actions";

type State = "none" | "pending" | "accepted";

/**
 * Follow / Requested / Following toggle for a profile page; `small` is the
 * row version in people lists, where Follow can read "Follow back".
 */
export function ProfileFollowButton({
  actorUri,
  initial,
  locked,
  small = false,
  followLabel,
}: {
  actorUri: string;
  initial: State;
  locked: boolean;
  small?: boolean;
  followLabel?: string;
}) {
  const [state, setState] = useState<State>(initial);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState(false);
  const [pending, startTransition] = useTransition();

  const label =
    state === "none"
      ? (followLabel ?? (locked ? "Request to follow" : "Follow"))
      : state === "pending"
        ? hover
          ? "Cancel request"
          : "Requested"
        : hover
          ? "Unfollow"
          : "Following";

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={() => {
          setFailed(false);
          const follow = state === "none";
          startTransition(async () => {
            const r = await toggleFollowAction(actorUri, follow).catch(() => ({ ok: false, state }));
            if (r.ok) setState(r.state);
            else setFailed(true);
          });
        }}
        className={`${small ? "h-8 min-w-[6.5rem] px-3 text-[13.5px]" : "h-[38px] min-w-[7.5rem] px-4 text-[14.5px]"} rounded-lg font-medium transition-colors disabled:opacity-60 ${
          state === "none"
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : hover
              ? "bg-destructive/10 text-destructive ring-1 ring-destructive/30"
              : "border border-foreground bg-transparent text-foreground"
        }`}
      >
        {pending ? "…" : label}
      </button>
      {failed && <span className={`text-destructive ${small ? "text-[12px]" : "text-[13px]"}`}>Couldn&rsquo;t reach their server</span>}
    </div>
  );
}
