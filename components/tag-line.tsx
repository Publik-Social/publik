"use client";

import Link from "next/link";
import { useState } from "react";
import { isHashtag, tagHref } from "@/lib/hashtags";

const SHOWN = 3;

/**
 * A post's closing hashtags, quiet and small: the first few, then "+N" to
 * show the rest. The feed and the profile archive both use it
 * (lib/hashtags splits them off the text). Each leads to its page, unless
 * `link` is off: a visitor's page for it has only her own posts.
 */
export function TagLine({ tags, link = true, className = "mt-1.5" }: { tags: string[]; link?: boolean; className?: string }) {
  const [all, setAll] = useState(false);
  if (tags.length === 0) return null;
  const shown = all ? tags : tags.slice(0, SHOWN);
  return (
    <p className={`flex flex-wrap gap-x-2 gap-y-0.5 text-[13px] leading-5 text-muted-foreground ${className}`}>
      {shown.map((t) =>
        link && isHashtag(t) ? (
          <Link key={t} href={tagHref(t)} rel="tag" prefetch={false} onClick={(e) => e.stopPropagation()} className="break-all hover:text-highlight hover:underline">
            {t}
          </Link>
        ) : (
          <span key={t} className="break-all">{t}</span>
        ),
      )}
      {!all && tags.length > SHOWN && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAll(true);
          }}
          aria-label={`Show ${tags.length - SHOWN} more hashtags`}
          className="font-medium hover:text-highlight"
        >
          +{tags.length - SHOWN}
        </button>
      )}
    </p>
  );
}
