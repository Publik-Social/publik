"use client";

import { useRef } from "react";
import { Users, X } from "lucide-react";

/**
 * People management, off the main reading path (team review 2026-12-19):
 * following is occasional, so it lives in a sheet behind a button next to
 * the filters instead of above the stream. Native <dialog>: focus trap,
 * Esc and backdrop close come for free.
 */
export function PeopleSheet({ count, children }: { count: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-card px-3.5 text-[13px] font-medium text-muted-foreground ring-1 ring-border transition-colors hover:bg-muted hover:text-foreground"
        aria-haspopup="dialog"
      >
        <Users className="size-4" strokeWidth={2} />
        People
        <span className="font-semibold text-foreground">{count}</span>
      </button>
      <dialog
        ref={ref}
        aria-label="People"
        onClick={(e) => {
          if (e.target === ref.current) close(); // backdrop click
        }}
        className="m-auto w-[min(94vw,520px)] rounded-3xl bg-background p-0 text-foreground shadow-2xl ring-1 ring-border backdrop:bg-black/50 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
      >
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-[17px] font-bold tracking-tight">People</h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="pane-scroll flex flex-col gap-4 overflow-y-auto p-4">{children}</div>
        </div>
      </dialog>
    </>
  );
}
