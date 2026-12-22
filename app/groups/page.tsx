import Link from "next/link";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { countWaiting, groupActivity, groupHandle, listGroups, listMembers, MAX_GROUPS } from "@/lib/groups";
import { createGroupAction } from "@/app/groups/actions";
import { COMMUNITY_PAGE, hasCommunity } from "@/lib/community";
import { GroupMark, field, primaryButton } from "@/app/groups/ui";

export const metadata: Metadata = { title: "Groups" };

const ERRORS: Record<string, string> = {
  format: "The address can use 2–30 lowercase letters, numbers, - and _.",
  taken: "That address is taken. Try another.",
  name: "Give the group a name.",
  limit: "You can run one group for now.",
  plan: "Starting a group takes the Community add-on.",
};

/**
 * Groups (phase 1). For her: the group she runs and a form to start one.
 * For visitors: the groups on this Publik, each linking to its page.
 */
export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ error?: string; closed?: string }> }) {
  const { error, closed } = await searchParams;
  const authed = await isAuthed();
  const groups = listGroups();
  const host = new URL(config.origin).host;
  const canStart = hasCommunity();

  return (
    <main className="min-h-screen pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={getProfile()}
        authed={authed}
        unread={authed ? unreadCount() : 0}
        activity={authed ? unreadActivityCounts().total : 0}
        back="/"
      />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Groups" />
        <div className={`${measure} flex flex-col gap-7 pt-5 sm:pt-7`}>
          <p className="text-[15px] leading-[1.55] text-muted-foreground">
            {authed
              ? "A group is a place for conversation that you host. Anyone can take part from the app they already use: Publik, Mastodon and most others work."
              : "Groups on this Publik. Join from the app you already use."}
          </p>

          {closed && <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">The group is closed. Members&apos; posts stay on their own profiles.</p>}

          {groups.length > 0 && (
            <section className="flex flex-col gap-3" aria-label="Your groups">
              {groups.map((g) => {
                const waiting = authed ? countWaiting(g.id) + listMembers(g.id, "pending").length : 0;
                return (
                  <Link
                    key={g.id}
                    href={`/groups/${g.id}`}
                    className="flex items-center gap-4 rounded-(--r-media) border bg-card p-4 transition-colors hover:bg-muted/50"
                  >
                    <GroupMark name={g.name} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{g.name}</span>
                      <span className="block truncate font-mono text-[12.5px] text-muted-foreground">{groupHandle(g.id)}</span>
                      <span className="block text-[13px] text-muted-foreground">
                        {groupActivity(g.id) ?? "Nothing posted yet"}
                        {waiting > 0 && <span className="text-highlight"> · {waiting} waiting for you</span>}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </section>
          )}

          {authed && !canStart && groups.length < MAX_GROUPS && (
            <section className="rounded-(--r-panel) border bg-card p-5 sm:p-7" aria-label="Upgrade to start a group">
              <h2 className="font-display text-[24px] leading-tight">Upgrade to start a group</h2>
              <p className="mt-1 text-[14px] leading-[1.5] text-muted-foreground">
                Groups come with the Community add-on, together with support from readers. Members always join free, from the app they
                already use.
              </p>
              <Link href={COMMUNITY_PAGE} className={`${primaryButton} mt-5`}>
                Upgrade to start a group
              </Link>
            </section>
          )}

          {authed && canStart && groups.length < MAX_GROUPS && (
            <section className="rounded-(--r-panel) border bg-card p-5 sm:p-7" aria-label="Start a group">
              <h2 className="font-display text-[24px] leading-tight">Start a group</h2>
              <p className="mt-1 text-[14px] text-muted-foreground">
                You can change everything except the address later. Groups are public: anyone can read what&apos;s shared in them.
              </p>
              {error && ERRORS[error] && (
                <p className="mt-4 rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{ERRORS[error]}</p>
              )}
              <form action={createGroupAction} className="mt-5 flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">Name</span>
                  <input name="name" required maxLength={60} placeholder="Book club" className={field} />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">Address</span>
                  <span className="flex items-center rounded-lg border bg-background focus-within:border-ring/60">
                    <span className="pl-3 font-mono text-[14px] text-muted-foreground">@</span>
                    <input
                      name="id"
                      required
                      pattern="[a-z0-9][a-z0-9_\-]{1,29}"
                      maxLength={30}
                      placeholder="bookclub"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className="h-[38px] min-w-0 flex-1 bg-transparent px-1 font-mono text-[14px] outline-none"
                    />
                    <span className="pr-3 font-mono text-[14px] text-muted-foreground">@{host}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">What people search for to join. It can&apos;t be changed later.</span>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">What it&apos;s about</span>
                  <textarea name="summary" rows={2} maxLength={500} placeholder="We read one book a month and talk about it here." className={`${field} h-auto py-2`} />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">Rules</span>
                  <textarea name="rules" rows={3} maxLength={2000} placeholder="Be kind. No spoilers without a warning." className={`${field} h-auto py-2`} />
                  <span className="text-xs text-muted-foreground">Shown to everyone before they join. You&apos;re responsible for what the group shares.</span>
                </label>
                <button type="submit" className={primaryButton}>
                  Start the group
                </button>
              </form>
            </section>
          )}

          {!authed && groups.length === 0 && <p className="text-sm text-muted-foreground">There are no groups here yet.</p>}
        </div>
      </div>
    </main>
  );
}
