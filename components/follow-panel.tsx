"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { unfollowAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { FollowForm } from "@/components/follow-form";
import { profileHref } from "@/lib/people-href";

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
    <section className="surface flex flex-col gap-3 p-4">
      <FollowForm />
      {people.length === 0 && (
        <p className="px-1 text-[13px] text-muted-foreground">
          Nobody yet. Paste someone&rsquo;s address above, or a link to their profile; their posts arrive here once they accept.
        </p>
      )}
      {people.length > 3 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-fit items-center gap-2 rounded-full px-1 text-left text-[13px] text-muted-foreground hover:text-foreground"
          aria-expanded={expanded}
        >
          <span className="flex -space-x-2">
            {people.slice(0, 4).map((p) => (
              <span key={p.actor_uri} className="rounded-full ring-2 ring-card">
                <ActorAvatar name={p.name} handle={p.handle} size={22} />
              </span>
            ))}
          </span>
          <span>
            <span className="font-semibold text-foreground">{accepted}</span> following
            {pending > 0 ? ` · ${pending} pending` : ""}
          </span>
          <ChevronDown className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
      )}
      {(expanded || people.length <= 3) && people.length > 0 && (
        <ul className="-mx-1 flex flex-col">
          {people.map((p) => (
            <li
              key={p.actor_uri}
              className="flex items-center justify-between gap-2 rounded-xl px-1 py-1.5 text-sm transition-colors hover:bg-muted/50"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <ActorAvatar name={p.name} handle={p.handle} size={32} />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="flex items-center gap-1.5">
                    <a href={profileHref(p.handle, p.actor_uri) ?? undefined} className="truncate font-medium hover:underline">
                      {p.name ?? p.handle}
                    </a>
                    {p.state !== "accepted" && (
                      <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">
                        pending
                      </span>
                    )}
                  </span>
                  <span className="truncate text-xs text-muted-foreground select-all">{p.handle}</span>
                </span>
              </span>
              <form action={unfollowAction}>
                <input type="hidden" name="actor_uri" value={p.actor_uri} />
                <button
                  type="submit"
                  className="h-7 shrink-0 rounded-lg px-3 text-xs font-medium text-muted-foreground ring-1 ring-border transition-colors hover:bg-destructive/10 hover:text-destructive hover:ring-destructive/30"
                >
                  {p.state === "accepted" ? "Unfollow" : "Cancel request"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
