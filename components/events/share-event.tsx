"use client";

import { useState } from "react";
import { bigButton } from "@/components/events/parts";
import { Button } from "@/components/ui/button";

/** Copies the event's address. */
export function ShareEvent({ url, label = "Copy the link", variant = "secondary", className = bigButton }: { url: string; label?: string; variant?: "default" | "secondary"; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="lg"
      variant={variant}
      className={className}
      onClick={() =>
        navigator.clipboard?.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        })
      }
    >
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </Button>
  );
}
