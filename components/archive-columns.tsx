"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Side = "left" | "right";

/** Each post goes to whichever column is shorter so far. */
function sidesFor(heights: number[]): Side[] {
  let left = 0;
  let right = 0;
  return heights.map((h) => {
    if (left <= right) {
      left += h;
      return "left";
    }
    right += h;
    return "right";
  });
}

/**
 * The archive's two columns with no holes: a post follows straight under
 * the one above it, whatever stands beside it (Anna, 2026-12-21; before,
 * posts sat in rows and a short note beside a photo left a gap).
 *
 * Posts stay in date order in the page and float to their column, so phones
 * and screen readers get plain date order. The server guesses heights for
 * the first paint; real ones replace the guess once measured, again when a
 * picture loads or the width changes, but not when a post is opened up, so
 * nothing jumps sideways under the pointer.
 */
export function ArchiveColumns({ items }: { items: { key: string; id?: string; guess: number; node: ReactNode }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const keys = items.map((i) => i.key).join("|");
  const [measured, setMeasured] = useState<{ keys: string; sides: Side[] } | null>(null);
  const sides = measured?.keys === keys ? measured.sides : sidesFor(items.map((i) => i.guess));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = sidesFor([...el.children].map((c) => (c as HTMLElement).offsetHeight));
      setMeasured((prev) => (prev?.keys === keys && prev.sides.join() === next.join() ? prev : { keys, sides: next }));
    };
    // the width of the columns, and every picture: a photo's frame takes the
    // photo's shape once it has loaded. Reports once on observe, which is
    // the first measurement.
    const sizes = new Map<Element, string>();
    const resize = new ResizeObserver((entries) => {
      let changed = false;
      for (const { target } of entries) {
        const size = target === el ? `${el.clientWidth}` : `${target.clientWidth}x${target.clientHeight}`;
        if (sizes.get(target) !== size) changed = true;
        sizes.set(target, size);
      }
      if (changed) measure();
    });
    resize.observe(el);
    for (const img of el.querySelectorAll("img")) resize.observe(img);
    return () => resize.disconnect();
  }, [keys]);

  if (items.length === 1) {
    return (
      <div id={items[0].id} className="border-b">
        {items[0].node}
      </div>
    );
  }
  const firstRight = sides.indexOf("right");
  return (
    <div
      ref={ref}
      className="relative flow-root border-b sm:before:absolute sm:before:inset-y-0 sm:before:left-1/2 sm:before:border-l sm:before:border-border sm:before:content-['']"
    >
      {items.map((item, i) => (
        <div
          key={item.key}
          id={item.id}
          className={`relative min-w-0 sm:w-1/2 ${sides[i] === "left" ? "sm:float-left sm:clear-left sm:pr-6" : "sm:float-right sm:clear-right sm:pl-6"}`}
        >
          <div className={i === 0 ? "" : i === firstRight ? "max-sm:border-t" : "border-t"}>{item.node}</div>
        </div>
      ))}
    </div>
  );
}
