"use client";

import { useState } from "react";

/** A stable hue per name, so initials avatars are told apart at a glance. */
function hueFor(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 360;
}

/**
 * Identity anchor for every row: real avatar when known, otherwise a soft
 * tinted initials disc. size: post = 40, reply = 28, dm = 36.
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
  const hue = hueFor(handle ?? base);
  const showImage = src && !broken;

  return (
    <span
      aria-hidden={onClick == null ? true : undefined}
      onClick={onClick}
      className="flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold ring-1 ring-foreground/[0.06]"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.36)),
        ...(showImage
          ? {}
          : {
              background: `linear-gradient(135deg, oklch(0.88 0.07 ${hue}), oklch(0.78 0.11 ${(hue + 40) % 360}))`,
              color: `oklch(0.32 0.1 ${hue})`,
            }),
      }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        initials
      )}
    </span>
  );
}
