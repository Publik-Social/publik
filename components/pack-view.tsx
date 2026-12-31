import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { followPackAction } from "@/app/actions";
import { FollowAllButton } from "@/components/follow-all-button";
import { FollowButton } from "@/components/follow-button";
import { PersonRow } from "@/components/person-row";
import { measure } from "@/components/page-frame";
import type { StarterPack } from "@/lib/starter-packs";

const ERRORS: Record<string, string> = {
  invalid: "That full username doesn't look right.",
  lookup: "Couldn't find that person. Their username may have changed.",
  unreachable: "Their server didn't answer. Try again in a moment.",
};

/** "https://mastodon.social/@ada" from "@ada@mastodon.social": where most fediverse apps keep a profile */
export function profileUrlOf(handle: string): string {
  const [user, host] = handle.replace(/^@/, "").split("@");
  return `https://${host}/@${user}`;
}

/**
 * One starter pack: who made it or why, Follow all, then everyone in it
 * with their own Follow. For visitors (her public pack page) the rows
 * link out to each person's profile instead; following happens in their
 * own app.
 */
export function PackView({
  pack,
  states,
  back,
  hidden,
  authed,
  notice,
}: {
  pack: StarterPack;
  /** address (lower case) → 'pending' | 'accepted', for people she follows */
  states: Map<string, string>;
  /** this page, to come back to after a single Follow */
  back: string;
  /** what followPackAction needs to find this pack again */
  hidden: Record<string, string>;
  authed: boolean;
  notice: { followed?: string; failed?: string; error?: string; skipped?: string };
}) {
  const todo = pack.people.filter((p) => !states.has(p.handle.toLowerCase())).length;
  const followed = Number(notice.followed ?? 0);
  const failed = Number(notice.failed ?? 0);
  const skipped = Number(notice.skipped ?? 0);

  return (
    <div className={`${measure} flex flex-col gap-5 pt-6`}>
      {pack.description && <p className="font-serif text-[19px] leading-[1.45] text-ink-2">{pack.description}</p>}

      {(notice.followed != null || notice.error || skipped > 0) && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 text-[14.5px]">
          <p className="min-w-0 flex-1 basis-56">
          {notice.error
            ? ERRORS[notice.error] ?? "That didn't work. Try again in a moment."
            : notice.followed != null
              ? `${followed} more ${followed === 1 ? "person" : "people"} on their way to your feed. Most show up within a minute.` +
                (failed > 0 ? ` ${failed} couldn't be reached; their username may have changed.` : "")
              : `Saved. ${skipped} ${skipped === 1 ? "line wasn't a full username" : "lines weren't full usernames"} and ${skipped === 1 ? "was" : "were"} left out.`}
          </p>
          {!notice.error && followed > 0 && (
            <Link href="/" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Go to your feed
            </Link>
          )}
        </div>
      )}

      {authed && pack.people.length > 0 && (
        <form action={followPackAction} className="flex flex-wrap items-center gap-3">
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <FollowAllButton count={todo} />
          <span className="text-[13.5px] text-muted-foreground">or pick people one by one below</span>
        </form>
      )}

      {pack.people.length === 0 ? (
        <p className="py-4 text-[14.5px] text-muted-foreground">Nobody in this pack yet.</p>
      ) : (
        <ul className="divide-y border-t">
          {pack.people.map((p) => {
            const state = states.get(p.handle.toLowerCase());
            return (
              <PersonRow
                key={p.handle}
                uri={profileUrlOf(p.handle)}
                handle={p.handle}
                name={p.name}
                about={p.about}
                linkOut={!authed}
                action={
                  !authed ? null : state ? (
                    <span className="shrink-0 px-1 text-[13.5px] text-muted-foreground">
                      {state === "accepted" ? "Following" : "Requested"}
                    </span>
                  ) : (
                    <FollowButton handle={p.handle} next={back} />
                  )
                }
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
