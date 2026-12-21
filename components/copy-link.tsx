"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copy the pack's public link, to share it. */
export function CopyLink({ link }: { link: string }) {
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
      className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13.5px] font-medium text-primary-foreground transition hover:opacity-90"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Link copied" : "Copy link to share"}
    </button>
  );
}
