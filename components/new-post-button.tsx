"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EssayIcon, EventIcon, PlusIcon, StoryMark } from "@/components/icons";
import { Mail, PenLine } from "lucide-react";

/**
 * The tab bar's +: five ways in instead of a form. Post opens the composer (note, photos or a video), Story
 * the full-screen story editor, Essay the essay editor, Newsletter the same
 * with links first, Event the form for an event.
 */
export function NewPostButton({ current, pill = false }: { current?: boolean; /** the round, outlined pen in the phone pill */ pill?: boolean }) {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState(0);
  useEffect(() => {
    if (!open) return;
    // how many essays wait, said on the Essay row; without an answer the row just says what it is
    fetch("/api/counts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { drafts?: number } | null) => setDrafts(c?.drafts ?? 0))
      .catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label="New post"
        aria-haspopup="dialog"
        aria-expanded={open}
        {...(current ? { "aria-current": "page" as const, "data-on": "" } : {})}
        onClick={() => setOpen(true)}
        className={
          pill
            ? "flex size-10 shrink-0 items-center justify-center rounded-[12px] border border-tonal-edge bg-tonal text-foreground transition hover:bg-tonal-hover active:scale-95"
            : "flex h-10 w-12 items-center justify-center rounded-lg bg-action text-action-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(15_29_54/0.16)] transition hover:bg-action-hover active:scale-95"
        }
      >
        {pill ? <PenLine className="size-[18px]" strokeWidth={1.5} /> : <PlusIcon className="size-[23px]" strokeWidth={1.6} />}
      </button>
      {/* portalled to <body>: inside the blurred pill, a fixed sheet would be
          sized to the pill (backdrop-filter makes it the containing block) */}
      {open &&
        createPortal(
        <div className="fixed inset-0 z-[70] bg-foreground/35 animate-in fade-in duration-150" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="New">
          <nav
            className="absolute inset-x-0 bottom-0 rounded-t-(--r-panel) bg-background px-[18px] pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="mx-auto mb-3 block h-1 w-[38px] rounded-full bg-border" aria-hidden />
            <Door href="/compose" title="Post" text="A note, photos or a video" onPick={() => setOpen(false)}>
              <PenLine className="size-[22px]" strokeWidth={1.5} />
            </Door>
            <Door href="/compose?kind=story" title="Story" text="Full screen, gone in 24 hours" onPick={() => setOpen(false)}>
              <StoryMark className="size-[22px]" />
            </Door>
            <Door href="/write" title="Essay" text={drafts > 0 ? `${drafts} draft${drafts === 1 ? "" : "s"} waiting` : "The editor, with cover and drafts"} onPick={() => setOpen(false)}>
              <EssayIcon className="size-[21px]" />
            </Door>
            <Door href="/write?newsletter" title="Newsletter" text="Links you like, and why" onPick={() => setOpen(false)}>
              <Mail className="size-[21px]" strokeWidth={1.5} />
            </Door>
            <Door href="/events/new" title="Event" text="A date and a place" onPick={() => setOpen(false)}>
              <EventIcon className="size-[22px]" />
            </Door>
          </nav>
        </div>,
          document.body,
        )}
    </>
  );
}

function Door({ href, title, text, onPick, children }: { href: string; title: string; text: string; onPick: () => void; children: React.ReactNode }) {
  return (
    <Link href={href} onClick={onPick} className="grid grid-cols-[52px_1fr] items-center gap-3.5 border-t py-3.5 first-of-type:border-t-0">
      <span className="flex size-[52px] items-center justify-center rounded-[14px] bg-tile text-highlight">{children}</span>
      <span>
        <span className="block font-display text-[21px] leading-tight tracking-[-0.01em]">{title}</span>
        <span className="text-[13px] text-muted-foreground">{text}</span>
      </span>
    </Link>
  );
}
