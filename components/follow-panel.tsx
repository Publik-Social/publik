import Link from "next/link";
import { unfollowAction } from "@/app/actions";
import { BlogList } from "@/components/blog-list";
import { FollowForm } from "@/components/follow-form";
import { PersonRow } from "@/components/person-row";
import { buttonVariants } from "@/components/ui/button";
import type { Blog } from "@/lib/blogs";

type Person = {
  actor_uri: string;
  handle: string | null;
  name: string | null;
  state: string;
  avatar?: string | null;
};

/**
 * People, the Following tab: follow someone new, then the blogs and
 * newsletters she follows (lib/blogs), then everyone she
 * follows (or has asked to), in hairline rows with a quiet Unfollow.
 */
export function FollowPanel({
  people,
  blogs,
  now,
  error,
  justFollowed,
  typing = false,
}: {
  people: Person[];
  blogs: Blog[];
  now: number;
  /** why the last follow didn't work */
  error?: string;
  /** the blog she followed a moment ago */
  justFollowed?: string;
  /** she came to follow someone: the field is ready to type in */
  typing?: boolean;
}) {
  const accepted = people.filter((p) => p.state === "accepted").length;
  const pending = people.length - accepted;

  return (
    <section aria-label="Following">
      <FollowForm error={error} typing={typing} />
      <p className="mt-2 px-1 text-[13.5px] text-muted-foreground">
        Paste the link to a blog or newsletter, and its new posts arrive in your feed too.
      </p>
      <BlogList blogs={blogs} now={now} justFollowed={justFollowed} />
      <div className="mt-6 flex items-baseline justify-between border-b border-foreground pb-2.5">
        <h3 className="font-display text-[22px] leading-none tracking-[-0.02em]">{blogs.length > 0 ? "People" : "Following"}</h3>
        <span className="text-[13.5px] text-muted-foreground tabular-nums">
          {accepted}
          {pending > 0 && ` · ${pending} requested`}
        </span>
      </div>
      {people.length === 0 ? (
        <p className="py-4 text-[14.5px] text-muted-foreground">
          Nobody yet. Paste a friend&rsquo;s link or full username above, or{" "}
          <Link href="/packs" className="font-medium text-foreground underline underline-offset-4">pick people from a starter pack</Link>.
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
