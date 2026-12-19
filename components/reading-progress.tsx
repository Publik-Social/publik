"use client";

import { useEffect, useRef } from "react";

/**
 * The thin accent line under the reading page's header (design round 3):
 * how far through the article you are. Written straight to the element's
 * width on scroll, no re-renders.
 */
export function ReadingProgress({ target }: { target: string }) {
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el || !bar.current) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      const done = span <= 0 ? 1 : Math.min(1, Math.max(0, -r.top / span));
      if (bar.current) bar.current.style.width = `${(done * 100).toFixed(2)}%`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [target]);
  return <span ref={bar} aria-hidden className="absolute bottom-[-1px] left-0 h-[2px] w-0 bg-highlight" />;
}
