import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import { ActorAvatar } from "@/components/actor-avatar";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { relative, requestClock } from "@/lib/relative";
import { profileHref } from "@/lib/people-href";
import { getGroup, groupHandle, listGroupPosts, listMembers, type GroupMember, type GroupPost } from "@/lib/groups";
import { closeGroupAction, memberAction, postAction, saveGroupAction } from "@/app/groups/actions";
import { GroupPostView, field, primaryButton, quietButton } from "@/app/groups/ui";

export const metadata: Metadata = { title: "Manage group" };

const NOTES: Record<string, { text: string; bad?: boolean }> = {
  created: { text: "Your group is ready. Share its address so people can join." },
  saved: { text: "Saved." },
  name: { text: "Give the group a name.", bad: true },
  reach: { text: "Couldn't reach their server. Nothing changed on their side; try again.", bad: true },
  confirm: { text: "Type the group's address to close it.", bad: true },
};

/**
 * Running a group, in four parts: waiting (join requests and first posts),
 * members, what the group has shared, and its settings.
 */
export default async function ManageGroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; saved?: string; error?: string }>;
}) {
  if (!(await isAuthed())) redirect("/login");
  const group = getGroup((await params).id);
  if (!group) notFound();
  const { created, saved, error } = await searchParams;
  const note = NOTES[error ?? (created ? "created" : saved ? "saved" : "")];
  const now = requestClock();
  const requests = listMembers(group.id, "pending");
  const waitingPosts = listGroupPosts(group.id, "waiting");
  const members = listMembers(group.id, "member");
  const blocked = listMembers(group.id, "blocked");
  const shared = listGroupPosts(group.id, "shared", 50);

  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={getProfile()} authed unread={unreadCount()} activity={unreadActivityCounts().total} back={`/groups/${group.id}`} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title={group.name} aside={groupHandle(group.id)} />
        <div className={`${measure} flex flex-col gap-8 pt-5 sm:pt-7`}>
          {note && <p className={`rounded-xl px-3 py-2.5 text-sm ${note.bad ? "bg-destructive/10 text-destructive" : "bg-muted"}`}>{note.text}</p>}

          <Section id="waiting" title="Waiting for you" count={requests.length + waitingPosts.length}>
            {requests.length + waitingPosts.length === 0 ? (
              <Empty>All clear. Join requests and first posts will show up here.</Empty>
            ) : (
              <div className="divide-y">
                {requests.map((m) => (
                  <MemberRow key={m.actor_uri} groupId={group.id} member={m} now={now} note="wants to join">
                    <Decision groupId={group.id} actor={m.actor_uri} value="remove" label="Decline" />
                    <Decision groupId={group.id} actor={m.actor_uri} value="approve" label="Let in" primary />
                  </MemberRow>
                ))}
                {waitingPosts.map((p) => (
                  <div key={p.id} className="flex flex-col gap-3 py-4">
                    <GroupPostView post={p} now={now} />
                    <div className="ml-[52px] flex gap-2">
                      <PostDecision groupId={group.id} post={p} value="remove" label="Turn away" />
                      <PostDecision groupId={group.id} post={p} value="approve" label="Let it through" primary />
                    </div>
                    <p className="ml-[52px] text-xs text-muted-foreground">Letting it through also lets their later posts through.</p>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section id="members" title="Members" count={members.length}>
            {members.length === 0 ? (
              <Empty>No members yet. People join by following {groupHandle(group.id)} from their app.</Empty>
            ) : (
              <div className="divide-y">
                {members.map((m) => (
                  <MemberRow key={m.actor_uri} groupId={group.id} member={m} now={now} note={`joined ${relative(m.joined_at, now)} ago`}>
                    <Decision groupId={group.id} actor={m.actor_uri} value="remove" label="Remove" />
                    <BlockDecision groupId={group.id} actor={m.actor_uri} />
                  </MemberRow>
                ))}
              </div>
            )}
            {members.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Remove: they stop getting posts and can ask to join again. Block: they can&apos;t join or post again. Neither tells them.
              </p>
            )}
            {blocked.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-[13px] text-muted-foreground">{blocked.length} blocked</summary>
                <div className="divide-y">
                  {blocked.map((m) => (
                    <MemberRow key={m.actor_uri} groupId={group.id} member={m} now={now} note="blocked" />
                  ))}
                </div>
              </details>
            )}
          </Section>

          <Section id="posts" title="Shared posts" count={shared.length}>
            {shared.length === 0 ? (
              <Empty>Nothing shared yet.</Empty>
            ) : (
              <div className="divide-y">
                {shared.map((p) => (
                  <div key={p.id} className="flex flex-col gap-3 py-4">
                    <GroupPostView post={p} now={now} small={p.in_reply_to != null} />
                    <div className="ml-[52px] flex gap-2">
                      {!p.in_reply_to && <PostDecision groupId={group.id} post={p} value={p.pinned ? "unpin" : "pin"} label={p.pinned ? "Unpin" : "Pin"} />}
                      <PostDecision groupId={group.id} post={p} value="remove" label="Remove from group" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">Removing takes a post out of the group for everyone. It stays on its author&apos;s own profile.</p>
          </Section>

          <Section id="settings" title="Settings">
            <form action={saveGroupAction} className="flex flex-col gap-4">
              <input type="hidden" name="group" value={group.id} />
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Name</span>
                <input name="name" required maxLength={60} defaultValue={group.name} className={field} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">What it&apos;s about</span>
                <textarea name="summary" rows={2} maxLength={500} defaultValue={group.summary} className={`${field} h-auto py-2`} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Rules</span>
                <textarea name="rules" rows={4} maxLength={2000} defaultValue={group.rules} className={`${field} h-auto py-2`} />
              </label>
              <Choice
                name="join_mode"
                title="Who can join"
                value={group.join_mode}
                options={[
                  ["open", "Anyone"],
                  ["approve", "I let each person in"],
                ]}
              />
              <Choice
                name="post_mode"
                title="Who can post"
                value={group.post_mode}
                options={[
                  ["members", "Every member"],
                  ["owner", "Only me (members can still reply)"],
                ]}
              />
              <label className="flex items-start gap-2.5">
                <input type="checkbox" name="review_first_post" value="1" defaultChecked={group.review_first_post === 1} className="mt-0.5 size-4 accent-primary" />
                <span>
                  <span className="block text-sm font-medium">Check each new member&apos;s first post</span>
                  <span className="block text-xs text-muted-foreground">
                    You&apos;ll see it here first. Once you let one through, their next posts go straight to the group. People you let in yourself skip this.
                  </span>
                </span>
              </label>
              <button type="submit" className={primaryButton}>
                Save
              </button>
            </form>
          </Section>

          <Section id="close" title={`Close ${group.name}`}>
            <form action={closeGroupAction} className="flex flex-col gap-3">
              <input type="hidden" name="group" value={group.id} />
              <p className="text-[13.5px] text-muted-foreground">
                Members stop getting new posts and the address stops working for good. Their own posts stay on their profiles. You can&apos;t undo this. Type <span className="font-mono">{group.id}</span> to confirm.
              </p>
              <div className="flex gap-2">
                <input name="confirm" required placeholder={group.id} aria-label="Type the group's address to confirm" className={`${field} min-w-0 flex-1 font-mono`} />
                <button type="submit" className="h-[38px] rounded-lg border border-destructive px-4 text-[14.5px] font-medium text-destructive transition-colors hover:bg-destructive/10">
                  Close group
                </button>
              </div>
            </form>
          </Section>
          <Link href={`/groups/${group.id}`} className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to the group page
          </Link>
        </div>
      </div>
    </main>
  );
}

function Section({ id, title, count, children }: { id: string; title: string; count?: number; children: React.ReactNode }) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-24">
      <h2 className="flex items-center gap-2 border-b pb-2 text-[15px] font-semibold">
        {title}
        {count != null && count > 0 && <span className="rounded-full bg-tile px-2 py-0.5 text-xs text-highlight">{count}</span>}
      </h2>
      <div className="pt-1">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-5 text-[13.5px] text-muted-foreground">{children}</p>;
}

function MemberRow({ member, note, children }: { groupId: string; member: GroupMember; now: number; note: string; children?: React.ReactNode }) {
  const who = member.name || member.handle || new URL(member.actor_uri).hostname;
  const href = profileHref(member.handle, member.actor_uri);
  return (
    <article className="flex items-center gap-3 py-3">
      <ActorAvatar src={member.avatar} name={member.name} handle={member.handle} size={40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14.5px] leading-5">
          {href ? (
            <Link href={href} className="font-semibold hover:underline">
              {who}
            </Link>
          ) : (
            <span className="font-semibold">{who}</span>
          )}
        </p>
        <p className="truncate text-[13px] text-muted-foreground">
          {member.handle} · {note}
        </p>
      </div>
      {children && <div className="flex shrink-0 gap-2">{children}</div>}
    </article>
  );
}

function Decision({ groupId, actor, value, label, primary = false }: { groupId: string; actor: string; value: string; label: string; primary?: boolean }) {
  return (
    <form action={memberAction}>
      <input type="hidden" name="group" value={groupId} />
      <input type="hidden" name="actor" value={actor} />
      <button name="decision" value={value} className={primary ? `${quietButton} border-primary bg-primary text-primary-foreground hover:bg-primary/90` : quietButton}>
        {label}
      </button>
    </form>
  );
}

/** Block asks once more, and says what it does, before it happens. */
function BlockDecision({ groupId, actor }: { groupId: string; actor: string }) {
  return (
    <details className="group/block relative">
      <summary className={`${quietButton} cursor-pointer list-none group-open/block:bg-muted`}>Block</summary>
      <form
        action={memberAction}
        className="absolute right-0 z-10 mt-2 flex w-64 flex-col gap-2.5 rounded-(--r-media) border bg-card p-3.5 shadow-lg"
      >
        <input type="hidden" name="group" value={groupId} />
        <input type="hidden" name="actor" value={actor} />
        <p className="text-[13px] leading-[1.45]">They can&apos;t join or post again, and their new posts are refused. They won&apos;t be told.</p>
        <button name="decision" value="block" className={`${quietButton} w-fit border-destructive text-destructive hover:bg-destructive/10`}>
          Block them
        </button>
      </form>
    </details>
  );
}

function PostDecision({ groupId, post, value, label, primary = false }: { groupId: string; post: GroupPost; value: string; label: string; primary?: boolean }) {
  return (
    <form action={postAction}>
      <input type="hidden" name="group" value={groupId} />
      <input type="hidden" name="post" value={post.id} />
      <button name="decision" value={value} className={primary ? `${quietButton} border-primary bg-primary text-primary-foreground hover:bg-primary/90` : quietButton}>
        {label}
      </button>
    </form>
  );
}

function Choice({ name, title, value, options }: { name: string; title: string; value: string; options: [string, string][] }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{title}</legend>
      {options.map(([v, label]) => (
        <label key={v} className="flex items-center gap-2.5 text-[14px]">
          <input type="radio" name={name} value={v} defaultChecked={value === v} className="size-4 accent-primary" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
