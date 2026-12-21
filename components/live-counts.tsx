"use client";

/**
 * Fresher alerts (2026-12-21). Likes, mentions and messages reach the
 * server within seconds, but a page only showed them on the next page
 * load, and the home screen app often reopens on an old page. So:
 *
 * - every minute while the app is open and in front, the header and pill
 *   badges ask /api/counts for the new numbers (the page itself stays put,
 *   so nothing jumps while she reads);
 * - coming back to the app after a minute or more away refreshes the
 *   whole page, so the feed and the badges are current when she looks.
 *
 * Nothing runs while the app is in the background.
 */
import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type Counts = { unread: number; activity: number };

const POLL_MS = 60_000;
/** away at least this long → refresh the page on return */
const AWAY_MS = 60_000;

let latest: Counts | null = null;
const listeners = new Set<() => void>();

function publish(next: Counts) {
  if (latest && latest.unread === next.unread && latest.activity === next.activity) return;
  latest = next;
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function poll() {
  try {
    const res = await fetch("/api/counts", { cache: "no-store" });
    if (res.ok) publish((await res.json()) as Counts);
  } catch {
    // offline or the server is restarting: keep the numbers we have
  }
}

/** The newest counts: the page's own, until a poll brings newer ones. */
export function useLiveCounts(initial: Counts): Counts {
  // a freshly rendered page knows best
  useEffect(() => {
    publish(initial);
  }, [initial.unread, initial.activity]); // eslint-disable-line react-hooks/exhaustive-deps
  // numbers, not an object, so each snapshot is stable between renders
  const unread = useSyncExternalStore(subscribe, () => latest?.unread ?? initial.unread, () => initial.unread);
  const activity = useSyncExternalStore(subscribe, () => latest?.activity ?? initial.activity, () => initial.activity);
  return { unread, activity };
}

/** Mounted once per signed-in page (AppHeader): the minute poll and the refresh on return. */
export function LiveCounts() {
  const router = useRouter();
  useEffect(() => {
    let hiddenAt: number | null = document.visibilityState === "hidden" ? Date.now() : null;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const away = hiddenAt == null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (away >= AWAY_MS) router.refresh();
      else void poll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);
  return null;
}

/** A header icon link with its new-things dot, kept current by the poll. */
export function CountLink({
  href,
  label,
  noun,
  which,
  initial,
  className,
  children,
}: {
  href: string;
  label: string;
  /** "unread" / "new", for the accessible name */
  noun: string;
  which: keyof Counts;
  initial: Counts;
  className: string;
  children: React.ReactNode;
}) {
  const n = useLiveCounts(initial)[which];
  return (
    <Link href={href} className={className} aria-label={`${label}${n > 0 ? `, ${n} ${noun}` : ""}`} title={label}>
      {children}
      {n > 0 && <span aria-hidden className="absolute top-[9px] right-[10px] size-1.5 rounded-full bg-highlight ring-2 ring-background" />}
    </Link>
  );
}
