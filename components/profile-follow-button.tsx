"use client";

import { useState, useTransition } from "react";
import { toggleFollowAction } from "@/app/actions";

type State = "none" | "pending" | "accepted";

/** Follow / Requested / Following toggle for a profile page. */
export function ProfileFollowButton({ actorUri, initial, locked }: { actorUri: string; initial: State; locked: boolean }) {
  const [state, setState] = useState<State>(initial);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState(false);
  const [pending, startTransition] = useTransition();

  const label =
    state === "none"
      ? locked
        ? "Request to follow"
        : "Follow"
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
        className={`h-[38px] min-w-[7.5rem] rounded-lg px-4 text-[14.5px] font-medium transition-colors disabled:opacity-60 ${
          state === "none"
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : hover
              ? "bg-destructive/10 text-destructive ring-1 ring-destructive/30"
              : "border border-foreground bg-transparent text-foreground"
        }`}
      >
        {pending ? "…" : label}
      </button>
      {failed && <span className="text-[13px] text-destructive">Couldn&rsquo;t reach their server</span>}
    </div>
  );
}
