"use client";

import { useState, useTransition } from "react";
import { toggleFollowAction } from "@/app/actions";
import { buttonVariants } from "@/components/ui/button";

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
        className={buttonVariants({
          size: small ? "sm" : "default",
          variant: state === "none" ? "default" : hover ? "destructive" : "secondary",
          className: small ? "min-w-[6.5rem]" : "min-w-[7.5rem]",
        })}      >
        {pending ? "…" : label}
      </button>
      {failed && <span className={`text-destructive ${small ? "text-[12px]" : "text-[13px]"}`}>Couldn&rsquo;t reach their server</span>}
    </div>
  );
}
