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
import {
  conversationsThisMonth,
  countWaiting,
  getGroup,
  groupActivity,
  groupHandle,
  listMembers,
  listReplies,
  listThreads,
  type GroupPost,
} from "@/lib/groups";
import { writeAsGroupAction } from "@/app/groups/actions";
import { GroupPostView, field, primaryButton, quietButton } from "@/app/groups/ui";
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
  const fresh = conversationsThisMonth(group.id, now);
  const tally = [fresh > 0 ? `${fresh} ${fresh === 1 ? "conversation" : "conversations"} this month` : null, activity]
    .filter(Boolean)
    .join(" · ");
  const host = owner.name || config.displayHandle;
  const since = new Date(group.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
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
          <header className="flex flex-col">
            {/* the cover: the group's name set large, cropped, like a magazine's */}
            <div aria-hidden className="relative h-[118px] overflow-hidden rounded-(--r-media) bg-muted sm:h-[150px]">
              <span className="absolute right-3.5 top-3 font-mono text-[10.5px] tracking-[0.08em] text-muted-foreground uppercase">
                Since {since}
              </span>
              <span className="absolute -bottom-[0.27em] -left-[0.05em] font-display text-[132px] leading-none tracking-[-0.04em] whitespace-nowrap text-foreground/12 italic sm:text-[170px]">
                {group.name}
              </span>
            </div>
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
            {threads.length === 0 ? (
              <p className="border-t py-10 text-center text-sm text-muted-foreground">
                Nothing here yet. Members post by including <span className="font-mono">{handle}</span> in a public post.
              </p>
            ) : (
              threads.map((t) => {
                const replies = t.replies > 0 ? listReplies(group.id, t.object_uri) : [];
                const fromHost = t.local_id != null;
                return (
                  <article key={t.id} id={t.id} className="flex flex-col gap-3 border-t py-5">
                    {(t.pinned || fromHost) ? (
                      <p className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.08em] text-highlight uppercase">
                        {t.pinned ? <Pin className="size-3" strokeWidth={1.8} /> : null}
                        {[t.pinned ? "Pinned" : null, fromHost ? `From ${host.split(" ")[0]}` : null].filter(Boolean).join(" · ")}
                      </p>
                    ) : null}
                    <GroupPostView post={t} now={now} lead={fromHost} />
                    {replies.length > 0 && (
                      <details className="ml-[52px] group/replies" open={replies.length <= 3}>
                        <summary className="cursor-pointer list-none text-[13px] text-muted-foreground hover:text-foreground">
                          {repliedBy(replies)}
                        </summary>
                        <div className="mt-3 flex flex-col gap-4 border-l pl-5">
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
            {threads.length > 0 && <p className="border-t pt-4 text-center font-display text-[18px] text-muted-foreground" aria-hidden>◠</p>}
          </section>

          <p className="text-[12.5px] text-muted-foreground">
            Posts shared here are public. They stay on their authors&apos; own servers; the group passes them on to its members.
          </p>
        </div>
      </div>
    </main>
  );
}

/** "Ines and Johan replied", "Ines, Johan and 3 others replied": who, not how many. */
function repliedBy(replies: GroupPost[]): string {
  const names: string[] = [];
  for (const r of replies) {
    const n = (r.actor_name || r.actor_handle || "Someone").split(" ")[0];
    if (!names.includes(n)) names.push(n);
  }
  if (names.length === 1) return `${names[0]} replied`;
  if (names.length === 2) return `${names[0]} and ${names[1]} replied`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} replied`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others replied`;
}
