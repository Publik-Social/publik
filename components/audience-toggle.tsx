"use client";

import { Globe, Lock, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { EssayAudience, Visibility } from "@/lib/privacy";

/**
 * Who sees this post: "Followers" (followers only) or "Everyone" (public).
 * One quiet chip next to Post; a tap switches. The parent owns the value
 * (a hidden input or an action argument carries it).
 */
export function AudienceToggle({
  value,
  onChange,
  disabled,
}: {
  value: Visibility;
  onChange: (next: Visibility) => void;
  disabled?: boolean;
}) {
  const followers = value === "private";
  return (
    <Chip
      icon={followers ? Lock : Globe}
      label={followers ? "Followers" : "Everyone"}
      title={followers ? "Only your followers see this. Tap for everyone." : "Everyone can see this. Tap for followers only."}
      disabled={disabled}
      onClick={() => onChange(followers ? "public" : "private")}
    />
  );
}

const ESSAY = {
  private: { icon: Lock, label: "Followers", title: "Only your followers see this. Tap for everyone.", next: "public" },
  public: { icon: Globe, label: "Everyone", title: "Everyone can read all of it. Tap for supporters.", next: "supporters" },
  supporters: { icon: UserRoundCheck, label: "Supporters", title: "Everyone sees the opening, supporters read on. Tap for followers only.", next: "private" },
} as const;

/** The same chip for a published essay, with supporters as the third stop. */
export function EssayAudienceToggle({ value, onChange, disabled }: { value: EssayAudience; onChange: (next: EssayAudience) => void; disabled?: boolean }) {
  const { icon, label, title, next } = ESSAY[value];
  return <Chip icon={icon} label={label} title={title} disabled={disabled} onClick={() => onChange(next)} />;
}

function Chip({ icon: Icon, label, title, disabled, onClick }: { icon: LucideIcon; label: string; title: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`Who sees this: ${label}. Tap to change.`}
      title={title}
      className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
    >
      <Icon className="size-[14px]" strokeWidth={1.6} />
      {label}
    </button>
  );
}
