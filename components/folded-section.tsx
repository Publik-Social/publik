"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { rowHelp } from "@/components/setting-parts";

/**
 * A section of Settings or Manage that is looked at now and then: its title
 * and a line about it, the rest behind a tap. Opens by itself when the
 * address points at it (#details) or with `open`, for an answer inside.
 */
export function FoldedSection({ id, title, line, open = false, children }: { id: string; title: string; line: ReactNode; open?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const show = () => {
      if (window.location.hash !== `#${id}` || !box.current) return;
      box.current.open = true;
      box.current.scrollIntoView();
    };
    show();
    window.addEventListener("hashchange", show);
    return () => window.removeEventListener("hashchange", show);
  }, [id]);
  return (
    <details ref={box} id={id} open={open} className="group/fold scroll-mt-24 border-b">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-6 pb-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <h2 className="font-serif text-[22px] leading-[26px] tracking-[-0.015em]">{title}</h2>
          <span className={rowHelp}>{line}</span>
        </span>
        <ChevronDown aria-hidden className="mt-1.5 size-4 shrink-0 text-muted-foreground transition-transform group-open/fold:rotate-180" strokeWidth={1.6} />
      </summary>
      <div className="border-t pb-6">{children}</div>
    </details>
  );
}
