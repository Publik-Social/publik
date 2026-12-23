"use client";

import { Users } from "lucide-react";

export type PostToGroup = { actorUri: string; handle: string; name: string | null; private?: boolean };

/**
 * "Post to": her profile, or a group she joined. A group post goes to the
 * group, which passes it on to everyone in it: public, unless the group is
 * members only.
 * A members-only group's posts go to its members alone, privately.
 * A quiet chip like the audience one; only shown once she is in a group.
 */
export function PostToPicker({
  groups,
  value,
  onChange,
  disabled,
}: {
  groups: PostToGroup[];
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  if (groups.length === 0) return null;
  const chosen = groups.find((g) => g.actorUri === value);
  return (
    <label
      className="relative flex h-9 max-w-[11rem] items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-muted hover:text-foreground has-[:disabled]:opacity-45"
      title={chosen ? (chosen.private ? `Only members of ${chosen.name ?? chosen.handle} see this.` : `Everyone in ${chosen.name ?? chosen.handle} sees this, and anyone can.`) : "Post to your profile or to a group you're in"}
    >
      <Users className="size-[14px] shrink-0" strokeWidth={1.6} />
      <span className="truncate">{chosen ? (chosen.name ?? chosen.handle) : "Profile"}</span>
      <select
        name="to_group"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Post to"
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="">Your profile</option>
        {groups.map((g) => (
          <option key={g.actorUri} value={g.actorUri}>
            {g.name ?? g.handle}
            {g.private ? " (members only)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
