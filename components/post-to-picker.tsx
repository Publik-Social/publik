"use client";

import { Check, Minus, Users } from "lucide-react";
import { postAudience } from "@/lib/group-audience";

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
      title={chosen ? (chosen.private ? `Only members of ${chosen.name ?? chosen.handle} see this.` : `Members of ${chosen.name ?? chosen.handle} get this, and anyone who opens the group’s page can read it.`) : "Post to your profile or to a group you're in"}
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

/** "Who sees this", once a group is picked: who gets the post and who doesn't. */
export function GroupAudience({ group, className = "" }: { group: PostToGroup | undefined; className?: string }) {
  if (!group) return null;
  const { yes, no, note } = postAudience(group);
  return (
    <div role="note" aria-label="Who sees this" className={`rounded-(--r-media) bg-muted px-4 py-3 text-[13.5px] leading-[1.45] text-ink-2 ${className}`}>
      <p className="font-semibold text-foreground">Who sees this</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {yes.map((line) => (
          <li key={line} className="flex gap-2">
            <Check className="mt-0.5 size-3.5 shrink-0 text-highlight" strokeWidth={2.2} />
            {line}
          </li>
        ))}
        <li className="flex gap-2">
          <Minus className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" strokeWidth={2.2} />
          {no}
        </li>
      </ul>
      {note && <p className="mt-1.5 text-[12.5px] text-muted-foreground">{note}</p>}
    </div>
  );
}

/** "Post to Alpha testers" on the button, so where it goes is said once more. */
export function postLabel(groups: PostToGroup[], value: string): string {
  const g = groups.find((x) => x.actorUri === value);
  return g ? `Post to ${g.name ?? g.handle}` : "Post";
}
