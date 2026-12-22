"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/** Copy an address, to share it: a pack's public link, the podcast feed. */
export function CopyLink({ link, label = "Copy link to share", variant = "default" }: { link: string; label?: string; variant?: "default" | "secondary" }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(link).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        });
      }}
      className={buttonVariants({ size: "sm", variant })}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? (label === "Copy" ? "Copied" : "Link copied") : label}
    </button>
  );
}
