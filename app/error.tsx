"use client";

import { useEffect, useState } from "react";
import { reloadIfStale } from "@/components/reload-on-update";
import { Button } from "@/components/ui/button";

/**
 * Something on the page failed. After an update that is usually a page
 * from the old version (see reload-on-update): it reloads itself. Anything
 * else gets a quiet note and a way to try again.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading, setReloading] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!reloadIfStale(error)) setReloading(false);
  }, [error]);
  if (reloading) return null;
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="font-serif text-2xl">Something went wrong</p>
      <p className="max-w-sm text-sm text-muted-foreground">It may be a hiccup. Try again, or reload the page.</p>
      <Button type="button" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
