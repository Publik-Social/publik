"use client";

import { useState, useTransition } from "react";
import { RepostMark } from "@/components/icons";
import { toggleBoostAction } from "@/app/actions";

/**
 * Boost (re-share to her followers). Optimistic like the heart; reverts if
 * the Announce couldn't be sent. Non-public posts get a disabled icon with
 * the reason, so the bar keeps its rhythm.
 */
export function BoostButton({
  objectUri,
  initialBoosted,
  boostable,
}: {
  objectUri: string;
  initialBoosted: boolean;
  boostable: boolean;
}) {
  const [boosted, setBoosted] = useState(initialBoosted);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const allowed = boostable || boosted; // an existing boost can always be undone

  return (
    <button
      type="button"
      aria-pressed={boosted}
      aria-label={boosted ? "Undo repost" : "Repost"}
      title={
        !allowed
          ? "Only public posts can be reposted"
          : failed
            ? "Couldn't reach the network — try again"
            : boosted
              ? "Undo repost"
              : "Repost to your readers"
      }
      disabled={pending || !allowed}
      onClick={(e) => {
        e.stopPropagation();
        const next = !boosted;
        setBoosted(next);
        setFailed(false);
        startTransition(async () => {
          const result = await toggleBoostAction(objectUri, next).catch(() => ({ boosted: !next, ok: false }));
          setBoosted(result.boosted);
          if (!result.ok) setFailed(true);
        });
      }}
      className={`group/boost flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] transition-colors disabled:cursor-not-allowed ${
        boosted
          ? "text-highlight"
          : failed
            ? "text-destructive"
            : allowed
              ? "text-muted-foreground hover:bg-tile hover:text-highlight"
              : "text-muted-foreground/35"
      }`}
    >
      <RepostMark className="size-[18px] transition-transform group-active/boost:scale-125" strokeWidth={boosted ? 2.2 : 1.5} />
      {failed && <span>Not sent</span>}
    </button>
  );
}
