"use client";

import { useState, useTransition } from "react";
import { unmuteAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { buttonVariants } from "@/components/ui/button";

type Person = { actor_uri: string; kind: "mute" | "block"; handle: string | null; name: string | null; avatar: string | null };

/** People she muted or blocked from a post's ⋯ menu, each with its way back. */
export function MutedList({ people }: { people: Person[] }) {
  const [shown, setShown] = useState(people);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  if (shown.length === 0) {
    return <p className="text-xs text-muted-foreground">Nobody. Mute or block someone from the ⋯ menu on one of their posts.</p>;
  }
  return (
    <ul className="divide-y">
      {shown.map((p) => (
        <li key={p.actor_uri} className="flex items-center gap-3 py-2.5">
          <ActorAvatar src={p.avatar} name={p.name} handle={p.handle} size={28} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{p.name ?? p.handle ?? p.actor_uri}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {p.kind === "block" ? "Blocked" : "Muted"}
              {p.handle ? ` · ${p.handle}` : ""}
            </span>
          </span>
          <button
            type="button"
            disabled={busy === p.actor_uri}
            onClick={() => {
              setBusy(p.actor_uri);
              startTransition(async () => {
                const r = await unmuteAction(p.actor_uri).catch(() => ({ ok: false }));
                if (r.ok) setShown((list) => list.filter((x) => x.actor_uri !== p.actor_uri));
                setBusy(null);
              });
            }}
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            {busy === p.actor_uri ? "…" : p.kind === "block" ? "Unblock" : "Unmute"}
          </button>
        </li>
      ))}
    </ul>
  );
}
