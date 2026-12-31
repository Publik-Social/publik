"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Spot } from "@/lib/events/spot";

/** How much of the photo is outside its frame, in pixels of the screen. */
function hidden(box: HTMLElement): { x: number; y: number } {
  const img = box.querySelector("img");
  if (!img?.naturalWidth) return { x: 0, y: 0 };
  const { width, height } = img.getBoundingClientRect();
  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
  return { x: img.naturalWidth * scale - width, y: img.naturalHeight * scale - height };
}
const within = (n: number) => Math.min(100, Math.max(0, n));

/**
 * The photo of an event, dragged until the part she wants shows, with a
 * finger, a mouse or the arrow keys. It follows the finger exactly. A photo
 * that can only move sideways still lets the page scroll.
 */
export function MovePhoto({ spot, onMove, children }: { spot: Spot; onMove: (spot: Spot) => void; /** the photo, placed at `spot` */ children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<{ id: number; x: number; y: number; spot: Spot } | null>(null);
  const [room, setRoom] = useState<"x" | "y" | null>(null);

  useEffect(() => {
    const el = box.current!;
    const look = () => {
      const { x, y } = hidden(el);
      // a few pixels are nothing to choose from
      setRoom(y > 8 ? "y" : x > 8 ? "x" : null);
    };
    look();
    // `load` doesn't bubble, so it's caught on the way down
    el.addEventListener("load", look, true);
    const size = new ResizeObserver(look);
    size.observe(el);
    return () => {
      el.removeEventListener("load", look, true);
      size.disconnect();
    };
  }, []);

  const by = (start: Spot, dx: number, dy: number) => {
    const out = hidden(box.current!);
    onMove({ x: out.x > 1 ? within(start.x - (dx / out.x) * 100) : start.x, y: out.y > 1 ? within(start.y - (dy / out.y) * 100) : start.y });
  };

  return (
    <div>
      <div
        ref={box}
        role="group"
        aria-label={room ? "Photo. Move it with the arrow keys." : "Photo"}
        tabIndex={room ? 0 : undefined}
        className={`rounded-[16px] select-none outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_img]:pointer-events-none ${room ? "cursor-grab active:cursor-grabbing" : ""} ${room === "y" ? "touch-none" : room === "x" ? "touch-pan-y" : ""}`}
        onPointerDown={(e) => {
          if (!room || from.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, spot };
        }}
        onPointerMove={(e) => {
          const g = from.current;
          if (g?.id === e.pointerId) by(g.spot, e.clientX - g.x, e.clientY - g.y);
        }}
        onLostPointerCapture={() => (from.current = null)}
        onKeyDown={(e) => {
          const step = { ArrowUp: [0, -8], ArrowDown: [0, 8], ArrowLeft: [-8, 0], ArrowRight: [8, 0] }[e.key];
          if (!room || !step) return;
          e.preventDefault();
          by(spot, step[0], step[1]);
        }}
      >
        {children}
      </div>
      {room && <p className="mt-2 text-[14px] text-muted-foreground">Drag the photo to choose what shows.</p>}
    </div>
  );
}
