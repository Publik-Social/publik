"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { ShareMark } from "@/components/icons";

/** Share an article: the system share sheet where there is one, otherwise copy the link. */
export function ShareButton({ url, title, className = "" }: { url: string; title: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? "Link copied" : "Share"}
      title={copied ? "Link copied" : "Share"}
      className={`relative flex size-[38px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground ${className}`}
      onClick={async () => {
        if (navigator.share) {
          try {
            await navigator.share({ url, title });
            return;
          } catch (e) {
            if ((e as Error).name === "AbortError") return;
          }
        }
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {}
      }}
    >
      {copied ? <Check className="size-[18px]" strokeWidth={1.8} /> : <ShareMark className="size-[19px]" />}
    </button>
  );
}
