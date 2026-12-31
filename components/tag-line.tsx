"use client";

import { useState } from "react";

const SHOWN = 3;

/**
 * A post's closing hashtags, quiet and small: the first few, then "+N" to
 * show the rest. The feed and the profile archive both use it
 * (lib/hashtags splits them off the text).
 */
export function TagLine({ tags, className = "mt-1.5" }: { tags: string[]; className?: string }) {
  const [all, setAll] = useState(false);
  if (tags.length === 0) return null;
  const shown = all ? tags : tags.slice(0, SHOWN);
  return (
    <p className={`flex flex-wrap gap-x-2 gap-y-0.5 text-[13px] leading-5 text-muted-foreground ${className}`}>
      {shown.map((t) => (
        <span key={t} className="break-all">{t}</span>
      ))}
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
