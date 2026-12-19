"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/**
 * The visitor follow CTA (issue #6): Publik is single-actor, so following
 * means copying the handle into your own fediverse app. The handle comes
 * from the server: PUBLIC_ORIGIN is not exposed to client bundles.
 */
export function FollowCta({ handle }: { handle: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <section aria-label="Follow" className="surface flex flex-col gap-3 p-4">
      <p className="text-sm">
        Follow <span className="select-all font-semibold">{handle}</span> from your own fediverse app.
      </p>
      <div className="flex items-center gap-2 rounded-full bg-muted py-1 pr-1 pl-4">
        <code className="flex-1 truncate font-sans text-[13px] select-all">{handle}</code>
        <button
          type="button"
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[13px] font-medium text-primary-foreground transition hover:bg-primary/90 active:scale-[0.97]"
          onClick={() => {
            navigator.clipboard?.writeText(handle).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              },
              () => {},
            );
          }}
        >
          {copied ? <Check className="size-3.5" strokeWidth={2.5} /> : <Copy className="size-3.5" strokeWidth={2} />}
          {copied ? "Copied" : "Copy handle"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        Mastodon, Misskey, GoToSocial — any ActivityPub app can follow this address.
      </p>
    </section>
  );
}
