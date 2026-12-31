"use client";

import { useState, useTransition } from "react";
import { leaveByEmailAction, setPaceAction, signOutOfGroupAction } from "@/app/groups/by-email-actions";
import { InstantChoice } from "@/components/setting-controls";
import { Button } from "@/components/ui/button";

type Pace = "daily" | "weekly" | "none";

/** How often a member hears that there's something new. */
export function PaceChoice({ groupId, token, initial, short }: { groupId: string; token: string; initial: Pace; /** most of the month's emails are used */ short: boolean }) {
  return (
    <InstantChoice<Pace>
      title="Emails when there’s something new"
      help={{
        daily: short ? "Once a week for the rest of this month, because the group is short of emails. Then once a day again." : "At most one a day, and only when someone has written.",
        weekly: "At most one a week.",
        none: "You read on the group’s page when you like.",
      }}
      options={[
        ["daily", "Daily"],
        ["weekly", "Weekly"],
        ["none", "None"],
      ]}
      initial={initial}
      save={setPaceAction.bind(null, groupId, token)}
    />
  );
}

export function LeaveGroup({ groupId, token, name, own }: { groupId: string; token: string; name: string; /** signed in as this member */ own: boolean }) {
  const [asking, setAsking] = useState(false);
  const [withPosts, setWithPosts] = useState(false);
  const [state, setState] = useState<"here" | "left" | "failed">("here");
  const [pending, start] = useTransition();
  if (state === "left")
    return (
      <p role="status" className="rounded-(--r-media) bg-muted px-4 py-3.5 text-[15px]">
        You&rsquo;ve left {name}, and your address is deleted.
      </p>
    );
  return (
    <section aria-label="Leave the group">
      <h2 className="text-sm font-medium">Leave the group</h2>
      <p className="mt-0.5 text-[13.5px] leading-[1.5] text-muted-foreground">
        Your address is deleted. {own ? "You choose whether what you wrote stays." : "What you wrote stays, with your name. To delete it too, sign in on the group’s page first."}
      </p>
      {asking ? (
        <div className="mt-3 flex flex-col gap-3">
          {own && (
            <label className="flex items-center gap-2 text-[14.5px]">
              <input id="leave-posts" type="checkbox" checked={withPosts} onChange={(e) => setWithPosts(e.target.checked)} className="size-4 accent-primary" />
              Delete what I wrote too
            </label>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => start(async () => setState((await leaveByEmailAction(groupId, token, withPosts).catch(() => false)) ? "left" : "failed"))}
            >
              {pending ? "Leaving…" : `Leave ${name}`}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
              Stay
            </Button>
          </div>
          {state === "failed" && (
            <p role="alert" className="text-[13.5px] font-medium text-destructive">
              That didn&rsquo;t work. Reload the page and try again.
            </p>
          )}
        </div>
      ) : (
        <Button type="button" variant="secondary" className="mt-3" onClick={() => setAsking(true)}>
          Leave
        </Button>
      )}
    </section>
  );
}

export function SignOut({ groupId }: { groupId: string }) {
  return (
    <form action={signOutOfGroupAction.bind(null, groupId)}>
      <Button type="submit" variant="ghost">
        Sign out
      </Button>
    </form>
  );
}
