import Link from "next/link";
import { FollowButton } from "@/components/follow-button";
import type { ThreadParticipant } from "@/lib/social";

/**
 * "People in your threads" — conversation-based discovery (Anna, 2026-12-19).
 * Everyone who appears in arrived threads who you don't already follow,
 * with a one-tap follow. Silent when there's no one.
 */
export function ThreadParticipants({ people }: { people: ThreadParticipant[] }) {
  if (people.length === 0) return null;

  return (
    <section aria-label="People in your threads">
      <h2 className="text-[11px] tracking-wide text-muted-foreground uppercase">
        people in your threads
      </h2>
      <ul className="mt-2 flex flex-col">
        {people.map((p) => (
          <li
            key={p.actorUri}
            className="flex items-center justify-between gap-2 border-b border-dashed py-1.5 text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium">{p.actorName ?? p.actorHandle}</span>
              <span className="truncate text-xs text-muted-foreground select-all">
                {p.actorHandle ?? p.actorUri}
              </span>
            </span>
            <FollowButton handle={p.actorHandle ?? p.actorUri} />
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        they appear because people you follow reply to them.
      </p>
    </section>
  );
}
