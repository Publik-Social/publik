import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Pin } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { frame, measure } from "@/components/page-frame";
import { CopyLink } from "@/components/copy-link";
import { groupRule } from "@/lib/group-audience";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { myGroup } from "@/lib/joined-groups";
import { requestClock } from "@/lib/relative";
import {
  conversationsThisMonth,
  countWaiting,
  getGroup,
  groupActivity,
  groupHandle,
  groupsOn,
  listMembers,
  listReplies,
  listThreads,
  groupCover,
  isMembersOnly,
} from "@/lib/groups";
import { writeAsGroupAction } from "@/app/groups/actions";
import { GroupCover, GroupPostView, repliedBy } from "@/app/groups/ui";
import { JoinBox, type JoinProblem } from "@/app/groups/join-box";
import { IssueView } from "@/app/groups/issue";
import { NewSince } from "@/app/groups/new-since";
import { issuesByPost } from "@/lib/group-issues";
import { trialLink } from "@/app/groups/trial";

const JOIN_PROBLEMS: JoinProblem[] = ["server", "unsupported", "expired", "denied", "failed"];

import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const sideBox = "rounded-(--r-panel) bg-muted/60 px-[18px] py-4 text-[13.5px]";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ write?: string; joined?: string; join_error?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const group = getGroup((await params).id);
  if (!group) return {};
  // the cover is the picture link previews show when someone shares the group
  const cover = groupCover(group);
  return {
    title: group.name,
    // members only: the page isn't for search engines
    ...(isMembersOnly(group) && { robots: { index: false } }),
    description: group.summary || undefined,
    ...(cover && { openGraph: { title: group.name, description: group.summary || undefined, images: [new URL(cover.url, config.origin).href] } }),
  };
}

/**
 * A group's page: what it is, its rules, who runs it, how to join, and its
 * conversations, newest activity first with pinned posts on top. Works
 * like a small forum: likes only, no votes.
 */
export default async function GroupPage({ params, searchParams }: Params) {
  const group = getGroup((await params).id);
  if (!group) notFound();
  const { write, joined, join_error } = await searchParams;
  const authed = await isAuthed();
  const owner = getProfile();
  const now = requestClock();
  const members = isMembersOnly(group);
  // a members-only group shows visitors who it is and how to join, nothing more
  const hidden = members && !authed;
  const threads = hidden ? [] : listThreads(group.id);
  const issues = hidden ? new Map() : issuesByPost(group.id);
  const activity = groupActivity(group.id, now);
  const fresh = conversationsThisMonth(group.id, now);
  const tally = [fresh > 0 ? `${fresh} ${fresh === 1 ? "conversation" : "conversations"} this month` : null, activity]
    .filter(Boolean)
    .join(" · ");
  const host = owner.name || config.displayHandle;
  const since = new Date(group.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const waiting = authed ? countWaiting(group.id) + listMembers(group.id, "pending").length : 0;
  const handle = groupHandle(group.id);
  const reviewed = Boolean(group.review_first_post) && group.join_mode === "open";
  const replyIn = authed ? myGroup(`${config.origin}/users/${group.id}`) : null;

  return (
    <main className="min-h-screen pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={owner}
        authed={authed}
        unread={authed ? unreadCount() : 0}
        activity={authed ? unreadActivityCounts().total : 0}
        back="/?kind=groups"
        action={
          authed ? (
            <Link href={`/manage/groups/${group.id}`} className={buttonVariants({ variant: "secondary" })}>
              Manage{waiting > 0 ? ` · ${waiting}` : ""}
            </Link>
          ) : undefined
        }
      />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <div className="mx-auto grid max-w-[1040px] grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-10">
        <div className={`${measure} flex min-w-0 flex-col gap-6 lg:max-w-none`}>
          <header className="flex flex-col">
            <GroupCover name={group.name} note={`Since ${since}`} cover={groupCover(group)?.url} />
            <p className="mt-5 font-mono text-[11px] tracking-[0.08em] text-highlight uppercase">
              Group · Run by{" "}
              <Link href="/" className="hover:underline">
                {host}
              </Link>
            </p>
            <h1 className="mt-2 font-display text-[34px] leading-none tracking-[-0.02em] sm:text-[40px]">{group.name}</h1>
            {group.summary && <p className="mt-3 whitespace-pre-line font-display text-[19px] leading-[1.4] text-ink-2">{group.summary}</p>}
            <div className="mt-4 h-px bg-foreground" />
            <p className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 font-mono text-[12px] text-muted-foreground">
              <span>{tally || "New group"}</span>
              <span className="truncate">{handle}</span>
            </p>
          </header>

          {!authed && (
            <div id="join" className="scroll-mt-20">
              {groupsOn() ? (
                <JoinBox
                  groupId={group.id}
                  name={group.name}
                  handle={handle}
                  approve={group.join_mode === "approve" || members}
                  membersOnly={members}
                  rules={group.rules}
                  trial={trialLink()}
                  outcome={joined === "joined" || joined === "requested" ? joined : null}
                  problem={JOIN_PROBLEMS.includes(join_error as JoinProblem) ? (join_error as JoinProblem) : null}
                />
              ) : (
                <p className="rounded-(--r-media) bg-muted/60 px-4 py-3.5 text-[14.5px]">This group isn&rsquo;t taking new members right now. You can still read along.</p>
              )}
            </div>
          )}

          {(group.rules || reviewed) && (
            <section aria-label="Rules" className="rounded-(--r-media) bg-muted/60 px-4 py-3.5 lg:hidden">
              <h2 className="text-sm font-semibold">Rules</h2>
              {group.rules && <p className="mt-1 whitespace-pre-line text-[14.5px] leading-[1.55]">{group.rules}</p>}
              {reviewed ? (
                <p className="mt-1.5 text-[13px] text-muted-foreground">
                  A new member&apos;s first post is read by {owner.name || "the host"} before it&apos;s shared.
                </p>
              ) : null}
            </section>
          )}

          {replyIn && (
            <Link href={`/compose?to=${encodeURIComponent(replyIn.actorUri)}`} className={buttonVariants({ className: "self-start" })}>
              Write in the group
            </Link>
          )}

          {authed && (
            <details open={write === "1"} className="group/write rounded-(--r-panel) border bg-card">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-sm font-semibold">
                Write as {group.name}
                <span className="text-[13px] font-normal text-muted-foreground group-open/write:hidden">Welcome post or news</span>
              </summary>
              <form action={writeAsGroupAction} className="flex flex-col gap-3 px-5 pb-5">
                <p className="text-[13px] text-muted-foreground">Goes to every member, from the group.</p>
                <input type="hidden" name="group" value={group.id} />
                <Textarea name="body" aria-label={`Write as ${group.name}`} autoFocus={write === "1"} required rows={3} maxLength={5000} placeholder="Welcome! This month we're reading…" />
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-[13.5px]">
                    <input type="checkbox" name="pin" value="1" className="size-4 accent-primary" />
                    Pin to the top
                  </label>
                  <Button type="submit">Post</Button>
                </div>
              </form>
            </details>
          )}

          {hidden ? (
            <section aria-label="Members only" className="rounded-(--r-media) bg-muted/60 px-4 py-3.5">
              <h2 className="text-sm font-semibold">Members only</h2>
              <p className="mt-1 text-[14.5px] leading-[1.55]">
                Only members can read the conversations here. Ask to join, and once you&rsquo;re let in, posts reach you in your own app.
              </p>
            </section>
          ) : (
          <section aria-label="Conversations" className="flex flex-col">
            {threads.length === 0 ? (
              <p className="border-t py-10 text-center text-sm text-muted-foreground">
                {members ? (
                  <>Nothing here yet. Members post by mentioning <span className="font-mono">{handle}</span> in a post for mentioned people only.</>
                ) : (
                  <>Nothing here yet. Members post by including <span className="font-mono">{handle}</span> in a public post.</>
                )}
              </p>
            ) : (
              threads.map((t, i) => {
                const issue = issues.get(t.id);
                // the newest unpinned thread above this one, for the "New since" line
                const prev = threads.slice(0, i).filter((p) => !p.pinned).at(-1);
                const since = t.pinned ? null : <NewSince groupId={group.id} at={t.last_activity} above={prev?.last_activity ?? null} />;
                if (issue)
                  return (
                    <Fragment key={t.id}>
                      {since}
                      <article id={t.id} className="border-t py-5">
                        <IssueView group={group} issue={issue} card />
                      </article>
                    </Fragment>
                  );
                const replies = t.replies > 0 ? listReplies(group.id, t.object_uri) : [];
                const fromHost = t.local_id != null;
                return (
                  <Fragment key={t.id}>
                  {since}
                  <article id={t.id} className="flex flex-col gap-3 border-t py-5">
                    {(t.pinned || fromHost) ? (
                      <p className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.08em] text-highlight uppercase">
                        {t.pinned ? <Pin className="size-3" strokeWidth={1.8} /> : null}
                        {[t.pinned ? "Pinned" : null, fromHost ? `From ${host.split(" ")[0]}` : null].filter(Boolean).join(" · ")}
                      </p>
                    ) : null}
                    <GroupPostView post={t} now={now} lead={fromHost} replyIn={replyIn} />
                    {replies.length > 0 && (
                      <details className="ml-[52px] group/replies" open={replies.length <= 3}>
                        <summary className="cursor-pointer list-none text-[13px] text-muted-foreground hover:text-foreground">
                          {repliedBy(replies)}
                        </summary>
                        <div className="mt-3 flex flex-col gap-4 border-l pl-5">
                          {replies.map((r) => (
                            <GroupPostView key={r.id} post={r} now={now} small replyIn={replyIn} />
                          ))}
                        </div>
                      </details>
                    )}
                  </article>
                  </Fragment>
                );
              })
            )}
            {threads.length > 0 && <p className="border-t pt-4 text-center font-display text-[18px] text-muted-foreground" aria-hidden>◠</p>}
          </section>
          )}

          <p className="text-[12.5px] text-muted-foreground lg:hidden">
            {members
              ? "Members only: posts reach members as private copies from the group, like direct messages. Private, not encrypted."
              : "Posts shared here are public. They stay on their authors\u2019 own servers; the group passes them on to its members."}
          </p>
        </div>

        {/* about, rules and who sees what at the side, as on a joined group's page (app/people/[target]/group-home.tsx) */}
        <aside className="hidden flex-col gap-3.5 lg:flex">
          {group.summary && (
            <section className={sideBox}>
              <h2 className="font-semibold">About</h2>
              <p className="mt-2 whitespace-pre-line text-ink-2">{group.summary}</p>
            </section>
          )}
          {(group.rules || reviewed) && (
            <section className={sideBox}>
              <h2 className="font-semibold">Rules</h2>
              {group.rules && <p className="mt-2 whitespace-pre-line text-ink-2">{group.rules}</p>}
              {reviewed && (
                <p className="mt-2 text-[12.5px] text-muted-foreground">
                  A new member&apos;s first post is read by {owner.name || "the host"} before it&apos;s shared.
                </p>
              )}
            </section>
          )}
          <section className={sideBox}>
            <h2 className="font-semibold">Who sees what</h2>
            <p className="mt-2 text-ink-2">{groupRule({ name: group.name, handle, private: members })}</p>
          </section>
          {authed && (
            <section className={sideBox}>
              <h2 className="font-semibold">Members</h2>
              <p className="mt-2 text-ink-2">People join by following this address from their app.</p>
              <p className="mt-2 font-mono text-[12.5px] break-all text-muted-foreground select-all">{handle}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <CopyLink link={handle} label="Copy" variant="secondary" />
                <Link href={`/manage/groups/${group.id}#members`} className="text-highlight hover:underline">
                  See the members
                </Link>
              </div>
            </section>
          )}
        </aside>
        </div>
      </div>
    </main>
  );
}
