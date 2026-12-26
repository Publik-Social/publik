"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { countedPath } from "@/lib/counted-path";

/**
 * Tells her Publik that a page was opened, when she counts visits with
 * Plausible (lib/plausible.ts). It keeps nothing in the browser. Whoever is
 * counted gets a line about it at the foot of the page; she, and people
 * whose browser asks not to be tracked, aren't counted and don't.
 */
export function VisitCounter({ about }: { about: string }) {
  const path = usePathname() ?? "";
  const last = useRef<string | null>(null);
  const [counted, setCounted] = useState(false);

  useEffect(() => {
    // once for each page opened, also when React runs this twice
    if (last.current === path) return;
    last.current = path;
    if (!countedPath(path)) return;
    fetch("/api/visit", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ page: path + location.search, referrer: document.referrer }),
    }).then(
      (res) => setCounted(res.status === 202),
      () => {},
    );
  }, [path]);

  if (!counted || !countedPath(path)) return null;
  return (
    <p className="px-5 pb-8 text-center text-xs text-muted-foreground max-lg:pb-24">
      Visits here are counted with{" "}
      <a href={about} target="_blank" rel="noreferrer" className="underline underline-offset-[3px]">
        Plausible
      </a>
      , without cookies.
    </p>
  );
}
