"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, useTransition, type ReactNode } from "react";
import { PenLine } from "lucide-react";
import { RepostMark } from "@/components/icons";
import { toggleBoostAction } from "@/app/actions";

/**
 * Boost (re-share to her followers), as it is or with a comment of her own
 * (a quote, lib/quotes). Optimistic like the heart; reverts if
 * the Announce couldn't be sent. Non-public posts get a disabled icon with
 * the reason, so the bar keeps its rhythm.
 */
export function BoostButton({
  objectUri,
  initialBoosted,
  boostable,
  count = null,
  comment = true,
}: {
  objectUri: string;
  initialBoosted: boolean;
  boostable: boolean;
  /** their server's count when the post arrived; her own toggle moves it by one */
  count?: number | null;
  /** offer "Repost with a comment" too; without it a tap reposts at once */
  comment?: boolean;
}) {
  const [boosted, setBoosted] = useState(initialBoosted);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const allowed = boostable || boosted; // an existing boost can always be undone

  // their count when it arrived, moved by her own toggle; zero stays quiet
  const shown = count == null ? 0 : Math.max(0, count + (boosted ? 1 : 0) - (initialBoosted ? 1 : 0));
  const toggle = () => {
    const next = !boosted;
    setBoosted(next);
    setFailed(false);
    startTransition(async () => {
      const result = await toggleBoostAction(objectUri, next).catch(() => ({ boosted: !next, ok: false }));
      setBoosted(result.boosted);
      if (!result.ok) setFailed(true);
    });
  };
  const button = (
    <button
      type="button"
      aria-pressed={boosted}
      aria-haspopup={comment ? "menu" : undefined}
      aria-expanded={comment ? open : undefined}
      aria-label={boosted && !comment ? "Undo repost" : "Repost"}
      title={
        !allowed
          ? "Only public posts can be reposted"
          : failed
            ? "Couldn't reach the network — try again"
            : comment
              ? "Repost"
              : boosted
                ? "Undo repost"
                : "Repost to your followers"
      }
      disabled={pending || !allowed}
      onClick={(e) => {
        e.stopPropagation();
        if (comment) setOpen((o) => !o);
        else toggle();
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

  if (!comment) return button;
  const item = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14.5px] whitespace-nowrap text-foreground hover:bg-muted";
  return (
    <MenuShell open={open} onClose={() => setOpen(false)} button={button}>
      <button
        type="button"
        role="menuitem"
        className={item}
        onClick={() => {
          setOpen(false);
          toggle();
        }}
      >
        <RepostMark className="size-4 text-muted-foreground" strokeWidth={1.8} />
        {boosted ? "Undo repost" : "Repost"}
      </button>
      {boostable && (
        <Link role="menuitem" href={`/compose?quote=${encodeURIComponent(objectUri)}`} className={item} onClick={() => setOpen(false)}>
          <PenLine className="size-4 text-muted-foreground" strokeWidth={1.8} />
          Repost with a comment
        </Link>
      )}
    </MenuShell>
  );
}

/** A small menu under its button; closes on a click elsewhere or Escape. */
function MenuShell({ open, onClose, button, children }: { open: boolean; onClose: () => void; button: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {button}
      {open && (
        <div role="menu" className="surface absolute top-full left-0 z-30 mt-1 rounded-xl p-1 shadow-lg ring-1 ring-border" onClick={(e) => e.stopPropagation()}>
          {children}
        </div>
      )}
    </div>
  );
}
