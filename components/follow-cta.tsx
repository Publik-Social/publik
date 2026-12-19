"use client";

import { useState } from "react";
import { config } from "@/lib/config";

/**
 * The visitor follow CTA (issue #6): Publik is single-actor, so following
 * means copying the handle into your own fediverse app.
 */
export function FollowCta() {
  const [copied, setCopied] = useState(false);
  const handle = config.displayHandle;

  return (
    <section aria-label="Follow" className="flex flex-col gap-2 border p-4">
      <p className="text-sm">
        You can follow <span className="select-all font-medium">{handle}</span> from your own fediverse app.
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 truncate border bg-muted px-2 py-1.5 text-xs select-all">{handle}</code>
        <button
          type="button"
          className="h-8 shrink-0 border px-3 text-sm hover:bg-accent"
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
          {copied ? "copied ✓" : "copy handle"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        Mastodon, Misskey, GoToSocial — any ActivityPub app can follow this address.
      </p>
    </section>
  );
}
