"use client";

import { useSyncExternalStore } from "react";

/** "Thu 24 Dec, 08:00" in the time zone of whoever is looking. */
export function localTime(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}

const never = () => () => {};

/** The server doesn't know her time zone, so it writes UTC and the browser corrects it. */
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(never, () => localTime(iso), () => `${localTime(iso, "UTC")} UTC`);
  return <time dateTime={iso}>{text}</time>;
}
