import type { ReactNode } from "react";

/**
 * The parts Settings and Manage are made of (settings workshop,
 * 2026-12-22): one heading, one row, one card. White cards are only for
 * things (a meter, an address, an offer); everything else is rows between
 * hairlines. Controls that save by themselves are in setting-controls.
 */

/** A titled group of rows. */
export function Section({ id, title, children, className = "" }: { id?: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-label={title} className={`scroll-mt-24 ${className}`}>
      <h2 className="border-b pb-2 font-serif text-[22px] leading-[26px] tracking-[-0.015em]">{title}</h2>
      {children}
    </section>
  );
}

/** Rows with hairlines between them, never after the last. */
export function Rows({ children }: { children: ReactNode }) {
  return <div className="divide-y">{children}</div>;
}

export const rowTitle = "block text-sm font-medium";
export const rowHelp = "mt-0.5 block max-w-[440px] text-xs text-muted-foreground";

/** One thing: its name and a line about it on the left, what to do about it on the right. */
export function Row({ title, help, children, id }: { title: ReactNode; help?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <div id={id} className="flex min-h-[60px] scroll-mt-24 items-start justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <span className={rowTitle}>{title}</span>
        {help && <span className={rowHelp}>{help}</span>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

/** A thing on white: a meter, an address, an offer. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-(--r-media) border bg-card px-4 py-4 sm:px-5 ${className}`}>{children}</div>;
}

/** What just happened, or what went wrong, in one box under the title. */
export function Message({ children, bad = false }: { children: ReactNode; bad?: boolean }) {
  return (
    <p role={bad ? "alert" : "status"} className={`rounded-lg px-3.5 py-3 text-sm ${bad ? "bg-destructive/10 text-destructive" : "bg-muted"}`}>
      {children}
    </p>
  );
}

/** Nothing here yet, and what will be. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-4 text-sm text-muted-foreground">{children}</p>;
}
