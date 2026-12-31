"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { markConversationReadAction } from "@/app/actions";

/**
 * Fires once after a conversation opens in Messages: seen means read. On a
 * phone the newest conversation is rendered but hidden behind the list, so
 * it only counts when it is actually on screen (not inside display:none).
 */
export function MarkConversationRead({ actorUri, when }: { actorUri: string; when: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!when || ref.current?.offsetParent == null) return;
    // refresh so the list and the header badge drop the "new" count
    void markConversationReadAction(actorUri).then(() => router.refresh());
  }, [actorUri, when, router]);
  return <span ref={ref} aria-hidden className="block h-0" />;
}
