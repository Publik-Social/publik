import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Pin } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { frame, measure } from "@/components/page-frame";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { requestClock } from "@/lib/relative";
import { countWaiting, getGroup, groupActivity, groupHandle, listMembers, listReplies, listThreads } from "@/lib/groups";
import { writeAsGroupAction } from "@/app/groups/actions";
import { GroupMark, GroupPostView, field, primaryButton, quietButton } from "@/app/groups/ui";
import { JoinBox } from "@/app/groups/join-box";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const group = getGroup((await params).id);
  return group ? { title: group.name, description: group.summary || undefined } : {};
}

/**
 * A group's page: what it is, its rules, who runs it, how to join, and its
 * conversations, newest activity first with pinned posts on top. Works
 * like a small forum: likes only, no votes.
 */
export default async function GroupPage({ params }: Params) {
  const group = getGroup((await params).id);
  if (!group) notFound();
  const authed = await isAuthed();
  const owner = getProfile();
  const now = requestClock();
  const threads = listThreads(group.id);
  const activity = groupActivity(group.id, now);
  const waiting = authed ? countWaiting(group.id) + listMembers(group.id, "pending").length : 0;
  const handle = groupHandle(group.id);

  return (
    <main className="min-h-screen pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={owner}
        authed={authed}
        unread={authed ? unreadCount() : 0}
        activity={authed ? unreadActivityCounts().total : 0}
        back="/groups"
        action={
          authed ? (
            <Link href={`/groups/${group.id}/manage`} className={quietButton}>
              Manage{waiting > 0 ? ` · ${waiting}` : ""}
            </Link>
          ) : undefined
        }
      />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <div className={`${measure} flex flex-col gap-6`}>
          <header className="flex items-start gap-4 border-b border-foreground pb-5">
            <GroupMark name={group.name} size={64} />
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-[30px] leading-[1.05] tracking-[-0.02em] sm:text-[34px]">{group.name}</h1>
              <p className="mt-1 truncate font-mono text-[12.5px] text-muted-foreground">{handle}</p>
              <p className="mt-1 text-[13.5px] text-muted-foreground">
                Run by{" "}
                <Link href="/" className="text-foreground hover:underline">
                  {owner.name || config.displayHandle}
                </Link>
                {activity ? ` · ${activity}` : ""}
              </p>
            </div>
          </header>

          {group.summary && <p className="whitespace-pre-line font-serif text-[18px] leading-[1.5]">{group.summary}</p>}

          {!authed && <JoinBox groupId={group.id} name={group.name} handle={handle} approve={group.join_mode === "approve"} />}

          {(group.rules || (group.review_first_post && group.join_mode === "open")) && (
            <section aria-label="Rules" className="rounded-(--r-media) bg-muted/60 px-4 py-3.5">
              <h2 className="text-sm font-semibold">Rules</h2>
              {group.rules && <p className="mt-1 whitespace-pre-line text-[14.5px] leading-[1.55]">{group.rules}</p>}
              {group.review_first_post && group.join_mode === "open" ? (
                <p className="mt-1.5 text-[13px] text-muted-foreground">
                  A new member&apos;s first post is read by {owner.name || "the host"} before it&apos;s shared.
                </p>
              ) : null}
            </section>
          )}

          {authed && (
            <details className="group/write rounded-(--r-panel) border bg-card">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-sm font-semibold">
                Write as {group.name}
                <span className="text-[13px] font-normal text-muted-foreground group-open/write:hidden">Welcome post or news</span>
              </summary>
              <form action={writeAsGroupAction} className="flex flex-col gap-3 px-5 pb-5">
                <p className="text-[13px] text-muted-foreground">Goes to every member, from the group.</p>
                <input type="hidden" name="group" value={group.id} />
                <textarea name="body" required rows={3} maxLength={5000} placeholder="Welcome! This month we're reading…" className={`${field} h-auto py-2`} />
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-[13.5px]">
                    <input type="checkbox" name="pin" value="1" className="size-4 accent-primary" />
                    Pin to the top
                  </label>
                  <button type="submit" className={primaryButton}>
                    Post
                  </button>
                </div>
              </form>
            </details>
          )}

          <section aria-label="Conversations" className="flex flex-col">
            <h2 className="border-b pb-2 font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
              Conversations
            </h2>
            {threads.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Nothing here yet. Members post by including <span className="font-mono">{handle}</span> in a public post.
              </p>
            ) : (
              threads.map((t) => {
                const replies = t.replies > 0 ? listReplies(group.id, t.object_uri) : [];
                return (
                  <article key={t.id} id={t.id} className="flex flex-col gap-3 border-b py-5">
                    {t.pinned ? (
                      <p className="flex items-center gap-1.5 text-[12px] font-medium text-highlight">
                        <Pin className="size-3.5" strokeWidth={1.8} /> Pinned
                      </p>
                    ) : null}
                    <GroupPostView post={t} now={now} />
                    {replies.length > 0 && (
                      <details className="ml-[52px] group/replies" open={replies.length <= 3}>
                        <summary className="cursor-pointer list-none text-[13px] font-medium text-muted-foreground hover:text-foreground">
                          {replies.length} {replies.length === 1 ? "reply" : "replies"}
                        </summary>
                        <div className="mt-3 flex flex-col gap-4 border-l pl-4">
                          {replies.map((r) => (
                            <GroupPostView key={r.id} post={r} now={now} small />
                          ))}
                        </div>
                      </details>
                    )}
                  </article>
                );
              })
            )}
          </section>

          <p className="text-[12.5px] text-muted-foreground">
            Posts shared here are public. They stay on their authors&apos; own servers; the group passes them on to its members.
          </p>
        </div>
      </div>
    </main>
  );
}
