"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";

/**
 * The visitor follow box (issue #6, restyled in design round 3). Publik is
 * single-actor, so following means copying her address into the reader's
 * own app; RSS is the other door. No fediverse jargon up front: the fine
 * print explains the open standard for the curious. The handle comes from
 * the server: PUBLIC_ORIGIN is not exposed to client bundles.
 */
export function FollowCta({
  handle,
  name,
  avatar = null,
  domain,
}: {
  handle: string;
  name?: string;
  avatar?: string | null;
  domain?: string;
}) {
  const [copied, setCopied] = useState(false);
  const first = name?.split(/\s+/)[0];

  return (
    <section
      id="follow"
      aria-label="Follow"
      className="mt-9 scroll-mt-24 rounded-(--r-panel) border bg-card px-5 pt-6 sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-5 sm:px-7 sm:pt-7"
    >
      {name && (
        <span className="max-sm:mb-4 max-sm:block">
          <ActorAvatar src={avatar} name={name} handle={handle} size={60} />
        </span>
      )}
      <div className="min-w-0">
        <h2 className="font-serif text-[30px] leading-[1.02] tracking-[-0.022em] text-balance sm:text-[36px]">
          {first ? `Read ${first} where you already read.` : "Follow where you already read."}
        </h2>
        <p className="mt-2 max-w-[44ch] font-serif text-[17.5px] leading-[1.45] text-ink-2">
          No new account, no new app. Copy this address into the app you use to follow people.
        </p>
        <div className="mt-4 flex gap-2">
          <code className="flex h-[46px] min-w-0 flex-1 items-center truncate rounded-lg border bg-background px-3.5 font-sans text-[14.5px] text-ink-2 select-all">
            {handle}
          </code>
          <button
            type="button"
            className="flex h-[46px] shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-[14px] font-medium text-primary-foreground transition hover:bg-primary/90 active:scale-[0.97] sm:px-5"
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
            {copied ? <Check className="size-4" strokeWidth={2} /> : <Copy className="size-4" strokeWidth={1.6} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-3.5 text-[13.5px] text-ink-2">
          <a href="/feed.xml" className="border-b border-current pb-px font-medium">
            Or follow the essays by RSS
          </a>
        </p>
      </div>
      <p className="col-span-full mt-6 border-t py-3.5 text-[12px] leading-[1.5] text-muted-foreground">
        <b className="font-semibold text-ink-2">The fine print.</b> {domain ?? "This site"} speaks the open standard behind
        Mastodon, Threads and others, so any of those apps can follow it. Nothing to sign up for here.
      </p>
    </section>
  );
}
