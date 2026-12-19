"use client";

import { useState } from "react";

/**
 * Identity anchor for every row: real avatar when known, otherwise a quiet
 * initials block. size: post = 40, reply = 28, dm = 36.
 */
export function ActorAvatar({
  src,
  name,
  handle,
  size = 40,
  onClick,
}: {
  src?: string | null;
  name?: string | null;
  handle?: string | null;
  size?: number;
  onClick?: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const base = name ?? handle ?? "?";
  const initials = base
    .replace(/^@/, "")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

  return (
    <span
      aria-hidden={onClick == null ? true : undefined}
      onClick={onClick}
      className="flex shrink-0 select-none items-center justify-center overflow-hidden rounded-[9999px] border border-foreground/15 bg-muted text-xs font-medium text-foreground/80"
      style={{ width: size, height: size }}
    >
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        initials
      )}
    </span>
  );
}
