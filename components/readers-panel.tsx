import Link from "next/link";
import { CopyLink } from "@/components/copy-link";
import { config } from "@/lib/config";
import { PersonRow } from "@/components/person-row";
import { ProfileFollowButton } from "@/components/profile-follow-button";
import type { Follower } from "@/lib/followers";

/**
 * People, the Followers tab: everyone who follows her, newest first, each with a
 * Follow back button (or Following, when she already does).
 */
export function ReadersPanel({ readers }: { readers: Follower[] }) {
  const mutual = readers.filter((r) => r.back === "accepted").length;
  return (
    <section aria-label="Followers">
      <div className="flex items-baseline justify-between border-b border-foreground pb-2.5">
        <h3 className="font-display text-[22px] leading-none tracking-[-0.02em]">Following you</h3>
        <span className="text-[13.5px] text-muted-foreground tabular-nums">
          {readers.length}
          {mutual > 0 && ` · you follow ${mutual === readers.length ? "all" : mutual} back`}
        </span>
      </div>
      {readers.length === 0 ? (
        <div className="flex flex-col items-start gap-3 py-4">
          <p className="text-[14.5px] text-muted-foreground">Nobody yet. Send your link to someone who&rsquo;d like to follow you.</p>
          <CopyLink link={config.origin} label="Copy your link" variant="secondary" />
        </div>
      ) : (
        <ul className="divide-y">
          {readers.map((r) => (
            <PersonRow
              key={r.actor_uri}
              uri={r.actor_uri}
              handle={r.handle}
              name={r.name}
              avatar={r.avatar}
              action={
                <ProfileFollowButton actorUri={r.actor_uri} initial={r.back} locked={false} small followLabel="Follow back" />
              }
            />
          ))}
        </ul>
      )}
      <p className="border-t pt-3.5 text-[14.5px] text-muted-foreground">
        Do people still follow you somewhere else?{" "}
        <Link href="/settings/import/tell" className="font-medium text-foreground underline underline-offset-4">
          Tell them where you are
        </Link>
      </p>
    </section>
  );
}
