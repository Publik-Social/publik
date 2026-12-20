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
  count = null,
}: {
  objectUri: string;
  initialBoosted: boolean;
  boostable: boolean;
  /** their server's count when the post arrived; her own toggle moves it by one */
  count?: number | null;
}) {
  const [boosted, setBoosted] = useState(initialBoosted);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const allowed = boostable || boosted; // an existing boost can always be undone

  // their count when it arrived, moved by her own toggle; zero stays quiet
  const shown = count == null ? 0 : Math.max(0, count + (boosted ? 1 : 0) - (initialBoosted ? 1 : 0));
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
      className={`group/boost flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13.5px] transition-colors disabled:cursor-not-allowed ${
        boosted
          ? "text-highlight"
          : failed
            ? "text-destructive"
            : allowed
              ? "text-muted-foreground hover:bg-tile hover:text-highlight"
              : "text-muted-foreground/35"
      }`}
    >
      <RepostMark className="size-[18px] transition-transform group-active/boost:scale-125" strokeWidth={boosted ? 1.8 : 1.5} />
      {failed ? <span>Not sent</span> : shown > 0 && <span className="tabular-nums">{shown}</span>}
    </button>
  );
}
