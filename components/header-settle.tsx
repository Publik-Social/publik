"use client";

import { useEffect, useRef } from "react";

/**
 * Settles the running head: once the page has scrolled past the top, the
 * header gets data-settled and CSS takes it from 60 to 44px (globals.css).
 * Pages whose panes scroll on their own (the split home) never scroll the
 * window, so their head stays full. Renders an empty marker inside the
 * header and works on its parent.
 */
export function HeaderSettle() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const header = ref.current?.closest("header");
    if (!header) return;
    let settled = false;
    const update = () => {
      const next = window.scrollY > 80;
      if (next === settled) return;
      settled = next;
      header.toggleAttribute("data-settled", next);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return <span ref={ref} hidden />;
}
