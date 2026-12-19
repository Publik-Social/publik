import { ActorAvatar } from "@/components/actor-avatar";
import { profileHref } from "@/lib/people-href";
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
    <section aria-label="People in your threads" className="surface p-4">
      <h2 className="text-[15px] font-semibold">People in your threads</h2>
      <p className="text-xs text-muted-foreground">They appear because people you follow reply to them.</p>
      <ul className="-mx-1 mt-2 flex flex-col">
        {people.map((p) => (
          <li
            key={p.actorUri}
            className="flex items-center justify-between gap-2 rounded-xl px-1 py-1.5 text-sm hover:bg-muted/50"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <ActorAvatar name={p.actorName} handle={p.actorHandle} size={32} />
              <span className="flex min-w-0 flex-col leading-tight">
                <a href={profileHref(p.actorHandle, p.actorUri) ?? undefined} className="truncate font-medium hover:underline">
                  {p.actorName ?? p.actorHandle}
                </a>
                <span className="truncate text-xs text-muted-foreground select-all">{p.actorHandle ?? p.actorUri}</span>
              </span>
            </span>
            <FollowButton handle={p.actorHandle ?? p.actorUri} />
          </li>
        ))}
      </ul>
    </section>
  );
}
