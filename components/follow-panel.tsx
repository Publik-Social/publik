import Link from "next/link";
import { unfollowAction } from "@/app/actions";
import { FollowForm } from "@/components/follow-form";
import { PersonRow } from "@/components/person-row";
import { buttonVariants } from "@/components/ui/button";

type Person = {
  actor_uri: string;
  handle: string | null;
  name: string | null;
  state: string;
  avatar?: string | null;
};

/**
 * The People sheet's first half: follow someone new, then everyone she
 * follows (or has asked to), in hairline rows with a quiet Unfollow.
 */
export function FollowPanel({ people, error }: { people: Person[]; /** why the last follow didn't work */ error?: string }) {
  const accepted = people.filter((p) => p.state === "accepted").length;
  const pending = people.length - accepted;

  return (
    <section aria-label="Following">
      <FollowForm error={error} />
      <p className="mt-2 px-1 text-[13.5px] text-muted-foreground">
        Or find people in <Link href="/packs" className="font-medium text-highlight hover:underline">starter packs</Link>, and make your own to share.
      </p>
      <div className="mt-6 flex items-baseline justify-between border-b border-foreground pb-2.5">
        <h3 className="font-display text-[22px] leading-none tracking-[-0.02em]">Following</h3>
        <span className="text-[13.5px] text-muted-foreground tabular-nums">
          {accepted}
          {pending > 0 && ` · ${pending} requested`}
        </span>
      </div>
      {people.length === 0 ? (
        <p className="py-4 text-[14.5px] text-muted-foreground">
          Nobody yet. Type someone&rsquo;s address above; their posts arrive once they accept.
        </p>
      ) : (
        <ul className="divide-y">
          {people.map((p) => (
            <PersonRow
              key={p.actor_uri}
              uri={p.actor_uri}
              handle={p.handle}
              name={p.name}
              avatar={p.avatar}
              note={p.state === "accepted" ? undefined : "Requested"}
              action={
                <form action={unfollowAction}>
                  <input type="hidden" name="actor_uri" value={p.actor_uri} />
                  <button
                    type="submit"
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    {p.state === "accepted" ? "Unfollow" : "Cancel"}
                  </button>
                </form>
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}
