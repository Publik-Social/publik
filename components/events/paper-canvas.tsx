"use client";

import { useEffect, useRef } from "react";
import { drawPaper, lettersFor, type Paper, type PaperDate } from "@/lib/events/paper";

/** A paper picture as she makes it, drawn again with every letter. */
export function PaperCanvas({ paper: { kind, words }, date: { day, month }, closer, wide, className }: { paper: Paper; date: PaperDate; closer?: number; /** as a group's cover */ wide?: boolean; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let live = true;
    const draw = () => {
      if (!live) return;
      const { width, height } = canvas.getBoundingClientRect();
      const sharp = Math.max(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      drawPaper(canvas, { kind, words }, { day, month }, closer, wide);
    };
    draw();
    void lettersFor(`${words}${day}${month}`).then(draw);
    const size = new ResizeObserver(draw);
    size.observe(canvas);
    return () => {
      live = false;
      size.disconnect();
    };
  }, [kind, words, day, month, closer, wide]);
  return <canvas ref={ref} className={className} aria-hidden />;
}
