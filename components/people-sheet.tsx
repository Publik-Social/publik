"use client";

import { useEffect, useRef } from "react";
import { Users, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/** Asks the feed's People sheet to open, ready to type an address. */
export const OPEN_PEOPLE = "publik:open-people";

/** "Follow someone": opens People from elsewhere on the page. */
export function OpenPeople({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event(OPEN_PEOPLE))} className={className}>
      {children}
    </button>
  );
}

/**
 * People management, off the main reading path (team review 2026-12-19):
 * following is occasional, so it lives in a sheet behind a button next to
 * the filters instead of above the stream. Native <dialog>: focus trap,
 * Esc and backdrop close come for free. The trigger can sit in a caps
 * label, so the dialog resets font, case, tracking and size for its contents.
 */
export function PeopleSheet({
  count,
  children,
  label,
  title = "People",
  main = false,
  startOpen = false,
  triggerClassName = "tracking-[inherit] uppercase hover:text-foreground hover:underline hover:underline-offset-4",
}: {
  /** shown on the People button; left out when it would add up two lists */
  count?: number;
  children: React.ReactNode;
  /** a plain text trigger ("186 people") instead of the People button */
  label?: React.ReactNode;
  /** the sheet's heading */
  title?: string;
  /** the feed's own sheet: "/" and OpenPeople open it */
  main?: boolean;
  /** open when the page arrives: a follow didn't work, and the reason is inside */
  startOpen?: boolean;
  /** how the plain text trigger looks where it sits */
  triggerClassName?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!main) return;
    const open = () => {
      if (!ref.current?.open) ref.current?.showModal();
      ref.current?.querySelector<HTMLInputElement>('input[name="handle"]')?.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      window.dispatchEvent(new Event(OPEN_PEOPLE));
    };
    window.addEventListener(OPEN_PEOPLE, open);
    window.addEventListener("keydown", onKey);
    if (startOpen) {
      open();
      // said once: a reload shouldn't bring it back
      window.history.replaceState(null, "", "/");
    }
    return () => {
      window.removeEventListener(OPEN_PEOPLE, open);
      window.removeEventListener("keydown", onKey);
    };
  }, [main, startOpen]);
  const close = () => ref.current?.close();

  return (
    <>
      {label ? (
        <button
          type="button"
          onClick={() => ref.current?.showModal()}
          aria-haspopup="dialog"
          className={triggerClassName}
        >
          {label}
        </button>
      ) : (
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className={buttonVariants({ variant: "secondary", size: "sm", className: "font-sans tracking-normal normal-case" })}
        aria-haspopup="dialog"
      >
        <Users className="size-4" strokeWidth={2} />
        People
        {count != null && <span className="font-semibold text-foreground">{count}</span>}
      </button>
      )}
      <dialog
        ref={ref}
        aria-label={title}
        onClick={(e) => {
          if (e.target === ref.current) close(); // backdrop click
        }}
        className="m-auto w-[min(94vw,520px)] rounded-(--r-panel) bg-background p-0 text-left font-sans text-[15px] font-normal tracking-normal text-foreground normal-case shadow-2xl ring-1 ring-border backdrop:bg-black/50 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
      >
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between px-6 pt-5 pb-3">
            <h2 className="font-display text-[30px] leading-none tracking-[-0.022em]">{title}</h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="pane-scroll overflow-y-auto px-6 pt-1 pb-6">{children}</div>
        </div>
      </dialog>
    </>
  );
}
