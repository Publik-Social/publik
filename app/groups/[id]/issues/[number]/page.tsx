import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { frame, measure } from "@/components/page-frame";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { getGroup, groupsOn, isMembersOnly } from "@/lib/groups";
import { coverLine, getIssue, issueLabel, issueTitle, listIssues } from "@/lib/group-issues";
import { IssueView } from "@/app/groups/issue";
import { signedIn } from "@/app/groups/signed-in";
import { trialLink } from "@/app/groups/trial";

type Params = { params: Promise<{ id: string; number: string }> };

/** Members-only issues stay with members: they get the whole issue in their app, or read it here signed in. */
async function load(params: Params["params"]) {
  const { id, number } = await params;
  const group = getGroup(id);
  const n = Number(number);
  if (!group || !Number.isInteger(n)) return null;
  const issue = getIssue(group.id, n);
  if (!issue) return null;
  if (isMembersOnly(group) && !(await isAuthed()) && (await signedIn(group.id))?.member.state !== "member") return null;
  return { group, issue };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const found = await load(params);
  if (!found) return {};
  return {
    title: issueTitle(found.group, found.issue),
    description: coverLine(found.group, found.issue),
    ...(isMembersOnly(found.group) && { robots: { index: false } }),
  };
}

/**
 * One weekly issue as a page: the Reading room's newsletter. Anyone can
 * read a public group's issue, and join from its last lines.
 */
export default async function IssuePage({ params }: Params) {
  const found = await load(params);
  if (!found) notFound();
  const { group, issue } = found;
  const authed = await isAuthed();
  const member = !authed && (await signedIn(group.id)) != null;
  const owner = getProfile();
  const host = owner.name || config.displayHandle;
  const others = listIssues(group.id, 6).filter((i) => i.number !== issue.number);
  const trial = trialLink();

  return (
    <main className="min-h-screen pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={owner}
        authed={authed}
        unread={authed ? unreadCount() : 0}
        activity={authed ? unreadActivityCounts().total : 0}
        back={`/groups/${group.id}`}
      />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <article className={`${measure} flex flex-col`}>
          <header>
            <Link href={`/groups/${group.id}`} className="font-display text-[34px] leading-none tracking-[-0.02em] hover:underline sm:text-[40px]">
              {group.name}
            </Link>
            <div className="mt-4 h-px bg-foreground" />
          </header>
          <div className="mt-6">
            <IssueView group={group} issue={issue} />
          </div>

          <footer className="mt-12 flex flex-col gap-4 border-t pt-6">
            {!authed && !member && groupsOn() && (
              <div className="rounded-(--r-panel) bg-warm p-5 sm:p-6">
                <p className="font-display text-[22px] leading-tight italic">Want the next one?</p>
                <p className="mt-1 text-[14.5px] leading-[1.5] text-ink-2">
                  Join {group.name} free, and read along each Monday.
                </p>
                <Link href={`/groups/${group.id}#join`} className={`${buttonVariants({ size: "lg" })} mt-4`}>
                  Join {group.name}
                </Link>
              </div>
            )}
            {others.length > 0 && (
              <nav aria-label="Other issues" className="flex flex-col gap-1">
                <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">Other issues</p>
                {others.map((o) => (
                  <Link key={o.number} href={`/groups/${group.id}/issues/${o.number}`} lang={o.language} className="text-[14.5px] hover:underline">
                    {issueLabel(o)}
                  </Link>
                ))}
              </nav>
            )}
            <p className="text-[12.5px] text-muted-foreground">
              {group.name} is run by {host} on Publik: no ads, no algorithm.
              {trial && (
                <>
                  {" "}
                  <a href={trial} className="underline underline-offset-2 hover:text-foreground">
                    Start a group of your own →
                  </a>
                </>
              )}
            </p>
          </footer>
        </article>
      </div>
    </main>
  );
}
