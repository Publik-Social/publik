import { FollowButton } from "@/components/follow-button";
import { PersonRow } from "@/components/person-row";
import type { ThreadParticipant } from "@/lib/social";

/**
 * "In your threads": conversation-based discovery (Anna, 2026-12-19).
 * Everyone in arrived threads she doesn't follow yet, with a one-tap
 * Follow. Silent when there's no one.
 */
export function ThreadParticipants({ people }: { people: ThreadParticipant[] }) {
  if (people.length === 0) return null;

  return (
    <section aria-label="In your threads" className="mt-8">
      <div className="border-b border-foreground pb-2.5">
        <h3 className="font-display text-[22px] leading-none tracking-[-0.02em]">In your threads</h3>
        <p className="mt-1.5 text-[13.5px] text-muted-foreground">People the ones you follow are talking with.</p>
      </div>
      <ul className="divide-y">
        {people.map((p) => (
          <PersonRow
            key={p.actorUri}
            uri={p.actorUri}
            handle={p.actorHandle}
            name={p.actorName}
            avatar={p.actorAvatar}
            action={<FollowButton handle={p.actorHandle ?? p.actorUri} label="Follow" />}
          />
        ))}
      </ul>
    </section>
  );
}
