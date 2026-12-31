"use client";

import { useState } from "react";

/** A stable hue per name, so initials avatars are told apart at a glance. */
function hueFor(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % 360;
}

/**
 * Identity anchor for every row: real avatar when known, otherwise soft
 * tinted initials. size (the width): post = 40, reply = 28, dm = 36.
 *
 * Shape: an arch, 1:1.16 with a 6px base, from 28px up;
 * below that the arch can't read, so a soft tile. The radii are tokens
 * (--av-r, --av-r-xs), so circles are a one-line switch in globals.css.
 * Photos are cropped high (faces sit in the upper third of an arch).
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
  const arch = size >= 28;

  return (
    <span
      aria-hidden={onClick == null ? true : undefined}
      onClick={onClick}
      className="flex shrink-0 select-none items-center justify-center overflow-hidden font-semibold ring-1 ring-foreground/[0.06]"
      style={{
        width: size,
        height: arch ? Math.round(size * 1.16) : size,
        borderRadius: arch ? "var(--av-r)" : "var(--av-r-xs)",
        fontSize: Math.max(10, Math.round(size * 0.36)),
        ...(showImage
          ? {}
          : {
              background: `linear-gradient(160deg, oklch(0.93 0.035 ${hue}), oklch(0.86 0.05 ${(hue + 30) % 360}))`,
              color: `oklch(0.36 0.07 ${hue})`,
            }),
      }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          // one that failed before the page was ready never says so again
          ref={(el) => {
            if (el?.complete && el.naturalWidth === 0) setBroken(true);
          }}
          src={src}
          alt=""
          className="h-full w-full object-cover object-[50%_30%]"
          onError={() => setBroken(true)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
