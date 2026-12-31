"use client";

import { useState, useTransition } from "react";
import { collectFromReaderAction, type Collected } from "@/app/write/picks-actions";
import { Button } from "@/components/ui/button";

const SAID: Record<Collected | "failed", string> = {
  added: "In your next newsletter",
  already: "In your next newsletter",
  closed: "They haven’t said yes to that",
  full: "Your next newsletter is full",
  failed: "Try again",
};

/** Keeps a reader's comment, or the reader, for her next newsletter. */
export function ToNewsletter({ what, id }: { what: "comment" | "reader"; id: string }) {
  const [said, setSaid] = useState<Collected | "failed" | null>(null);
  const [busy, start] = useTransition();
  return (
    <Button type="button" size="sm" variant="secondary" disabled={busy || (said != null && said !== "failed")} onClick={() => start(async () => setSaid(await collectFromReaderAction(what, id).catch(() => "failed" as const)))}>
      {said ? SAID[said] : what === "reader" ? "Introduce them back" : "Add to newsletter"}
    </Button>
  );
}
