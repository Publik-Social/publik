"use client";

import { useState } from "react";

/**
 * A post marked sensitive (lib/sensitive.ts): its text and media sit
 * blurred behind the author's warning until she taps Show.
 */
export function SensitiveFold({ warning, children }: { warning: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return <>{children}</>;
  return (
    <div className="relative mt-1.5 min-h-28 overflow-hidden rounded-(--r-media)">
      <div aria-hidden inert className="pointer-events-none max-h-56 select-none blur-xl">
        {children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 rounded-(--r-media) bg-tile/70 p-4 text-center ring-1 ring-border">
        <span className="font-mono text-[10.5px] tracking-[0.06em] text-muted-foreground uppercase">Content warning</span>
        <p className="max-w-[32em] text-[14.5px] font-medium leading-snug">{warning}</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          className="h-8 rounded-full bg-background px-3.5 text-[13.5px] font-medium ring-1 ring-border transition-colors hover:text-highlight"
        >
          Show
        </button>
      </div>
    </div>
  );
}
