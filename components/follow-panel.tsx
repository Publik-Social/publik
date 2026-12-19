"use client";

import { useState } from "react";
import { followAction, unfollowAction } from "@/app/actions";
import { FollowForm } from "@/components/follow-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Person = {
  actor_uri: string;
  handle: string | null;
  name: string | null;
  state: string;
};

/**
 * Follow box + people list, at the top of the "others" pane. The list
 * collapses to a one-line summary once it grows — the stream below must
 * stay the main content.
 */
export function FollowPanel({ people }: { people: Person[] }) {
  const [expanded, setExpanded] = useState(people.length <= 3);
  const accepted = people.filter((p) => p.state === "accepted").length;
  const pending = people.length - accepted;

  return (
    <section className="flex flex-col gap-3">
      <FollowForm />
      {people.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Nobody yet — paste a fediverse handle above (or a profile URL). Their posts arrive here once they accept.
        </p>
      )}
      {people.length > 3 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-fit text-left text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          following {accepted}
          {pending > 0 ? ` · ${pending} pending` : ""} — {expanded ? "hide list" : "show list"}
        </button>
      )}
      {(expanded || people.length <= 3) && people.length > 0 && (
        <ul className="flex flex-col">
          {people.map((p) => (
            <li key={p.actor_uri} className="flex items-center justify-between gap-2 border-b border-dashed py-1.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium">{p.name ?? p.handle}</span>
                <span className="truncate text-xs text-muted-foreground select-all">{p.handle}</span>
                <Badge variant={p.state === "accepted" ? "secondary" : "outline"} className="shrink-0 text-[10px]">
                  {p.state === "accepted" ? "following" : "pending"}
                </Badge>
              </span>
              <form action={unfollowAction}>
                <input type="hidden" name="actor_uri" value={p.actor_uri} />
                <Button type="submit" variant="ghost" size="sm" className="h-7 shrink-0 text-muted-foreground">
                  unfollow
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
