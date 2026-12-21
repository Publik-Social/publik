"use client";

import { useEffect } from "react";
import { unstable_isUnrecognizedActionError } from "next/navigation";

const KEY = "publik:reloaded-for-update";

/**
 * A page left open across an update can call a server action the new
 * version no longer has ("Failed to find Server Action"). The fix is the
 * new page, so load it: once, not again within half a minute, so a real
 * fault can't loop. Returns true when it reloads.
 */
export function reloadIfStale(error: unknown): boolean {
  if (!unstable_isUnrecognizedActionError(error)) return false;
  const last = Number(sessionStorage.getItem(KEY) ?? 0);
  if (Date.now() - last < 30_000) return false;
  sessionStorage.setItem(KEY, String(Date.now()));
  window.location.reload();
  return true;
}

/** Catches it where it isn't thrown inside a page (a click handler's promise). */
export function ReloadOnUpdate() {
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      if (reloadIfStale(e.reason)) e.preventDefault();
    };
    const onError = (e: ErrorEvent) => {
      if (reloadIfStale(e.error)) e.preventDefault();
    };
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("error", onError);
    return () => {
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("error", onError);
    };
  }, []);
  return null;
}
