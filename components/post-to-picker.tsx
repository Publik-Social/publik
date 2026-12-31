"use client";

import { Check, Minus } from "lucide-react";
import { postAudience } from "@/lib/group-audience";

/** A group she joined, as the audience panel lists it. */
export type PostToGroup = { actorUri: string; handle: string; name: string | null; private?: boolean };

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
