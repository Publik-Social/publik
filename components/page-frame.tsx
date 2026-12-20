import type { ReactNode } from "react";

/**
 * One frame for every page (pages workshop, 2026-12-20).
 *
 * The header and every page share one outer edge: `frame` is 1064px of
 * content plus the --gutter on each side (1120 at 28px), the width the
 * essay hero already had. Kickers, titles, ink rules, mastheads and covers
 * sit on it. Running text (essays, notes, replies, forms, lists) sits in
 * the centred `measure` inside it. Tokens live in globals.css.
 */
export const frame = "mx-auto w-full max-w-[calc(var(--frame)+2*var(--gutter))] px-(--gutter)";
export const measure = "mx-auto w-full max-w-(--measure)";

/**
 * A page title set like the home page's "Following": the display serif
 * over an ink rule that runs the width of the frame, with an optional
 * mono kicker at the right edge ("As others see it", "3 new").
 */
export function PageHead({ title, aside, className = "" }: { title: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 border-b border-foreground pb-3 ${className}`}>
      <h1 className="font-display text-[30px] leading-none tracking-[-0.022em] sm:text-[32px]">{title}</h1>
      {aside && (
        <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase tabular-nums">{aside}</span>
      )}
    </div>
  );
}
