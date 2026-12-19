"use client";

import { useState, useTransition } from "react";
import { Repeat2 } from "lucide-react";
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
      aria-label={boosted ? "Undo boost" : "Boost"}
      title={
        !allowed
          ? "Only public posts can be boosted"
          : failed
            ? "Couldn't reach the network — try again"
            : boosted
              ? "Undo boost"
              : "Boost to your followers"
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
      className={`group/boost flex h-8 items-center gap-1 rounded-full px-2 text-[13px] transition-colors disabled:cursor-not-allowed ${
        boosted
          ? "text-emerald-600 dark:text-emerald-400"
          : failed
            ? "text-destructive"
            : allowed
              ? "text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
              : "text-muted-foreground/35"
      }`}
    >
      <Repeat2 className="size-[18px] transition-transform group-active/boost:scale-125" strokeWidth={boosted ? 2.5 : 2} />
      {failed && <span>Not sent</span>}
    </button>
  );
}
