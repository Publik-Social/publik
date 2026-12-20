"use client";

import { Globe, Lock } from "lucide-react";
import type { Visibility } from "@/lib/privacy";

/**
 * Who sees this post: "Followers" (followers only) or "Everyone" (public).
 * One quiet chip next to Post; a tap switches. A private profile pins it
 * to Followers. The parent owns the value (a hidden input or an action
 * argument carries it).
 */
export function AudienceToggle({
  value,
  onChange,
  locked = false,
}: {
  value: Visibility;
  onChange: (next: Visibility) => void;
  /** her profile is private: followers only, no choice */
  locked?: boolean;
}) {
  const followers = locked || value === "private";
  const Icon = followers ? Lock : Globe;
  const label = followers ? "Followers" : "Everyone";
  return (
    <button
      type="button"
      disabled={locked}
      onClick={() => onChange(followers ? "public" : "private")}
      aria-label={locked ? "Followers only: your profile is private" : `Who sees this: ${label}. Tap to change.`}
      title={locked ? "Your profile is private" : followers ? "Only your followers see this. Tap for everyone." : "Everyone can see this. Tap for followers only."}
      className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-muted hover:text-foreground disabled:cursor-default disabled:hover:bg-transparent"
    >
      <Icon className="size-[14px]" strokeWidth={1.6} />
      {label}
    </button>
  );
}
