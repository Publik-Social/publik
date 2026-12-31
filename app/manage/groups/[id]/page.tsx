import Link from "next/link";
import { CoverPicker } from "./cover-picker";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { closeGroupAction, groupRuleAction, memberAction, postAction, saveGroupAction } from "@/app/groups/actions";
import { readPaper } from "@/lib/events/paper";
import { GroupPostView } from "@/app/groups/post-view";
import { GroupMark } from "@/app/groups/ui";
import { ActorAvatar } from "@/components/actor-avatar";
import { CopyLink } from "@/components/copy-link";
import { FoldedSection } from "@/components/folded-section";
import { ManageShell } from "@/components/manage-shell";
import { OffNote } from "@/components/off-note";
import { Empty, Message, Rows, Section, rowHelp, rowTitle } from "@/components/setting-parts";
import { InstantChoice, InstantSwitch, SaveForm } from "@/components/setting-controls";
import { weeklyIssueOn } from "@/lib/group-issues";
import { GROUP_LANGUAGES } from "@/lib/group-words";
import { Button, buttonVariants } from "@/components/ui/button";
import { fieldClass, fieldSizes, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isAuthed } from "@/lib/auth";
import { hasCommunity, memberLimit } from "@/lib/community";
import { getGroup, groupCover, groupHandle, groupsOn, isByEmail, listGroupPosts, listGroups, listMembers, type GroupMember, type GroupPost } from "@/lib/groups";
import { config } from "@/lib/config";
import { emailEnv } from "@/lib/email/config";
import { emailsAreShort, groupEmailsThisMonth, groupUrl } from "@/lib/group-mail";
import { emailsOf, joinsByEmail, type EmailMember } from "@/lib/groups-by-email";
import { getProfile } from "@/lib/profile";
import { profileHref } from "@/lib/people-href";
import { relative, requestClock } from "@/lib/relative";

export const metadata: Metadata = { title: "Manage group" };

const NOTES: Record<string, { text: string; bad?: boolean }> = {
  saved: { text: "Saved." },
  name: { text: "Give the group a name.", bad: true },
  reach: { text: "Your answer is saved, but their server couldn’t be reached to tell them.", bad: true },
  full: { text: "The group is full, so they’re still waiting.", bad: true },
  confirm: { text: "Type the group’s address to close it.", bad: true },
};

const ago = (when: string) => (when === "just now" ? when : `${when} ago`);

/** Manage > Groups: who's waiting, members, what's been shared, who can do what, the details, and closing it. */
export default async function ManageGroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const group = getGroup((await params).id);
  if (!group) notFound();
  const { saved, error } = await searchParams;
  const note = NOTES[error ?? (saved ? "saved" : "")];
  const now = requestClock();
  const requests = listMembers(group.id, "pending");
  const waitingPosts = listGroupPosts(group.id, "waiting");
  const members = listMembers(group.id, "member");
  const blocked = listMembers(group.id, "blocked");
  const shared = listGroupPosts(group.id, "shared", 50);
  const handle = groupHandle(group.id);
  const on = groupsOn();
  const me = getProfile();
  const room = memberLimit();
  const full = members.length >= room;
  const byEmail = joinsByEmail();
  const emails = emailsOf(group.id);
  const mailed = groupEmailsThisMonth(group.id);
  const monthly = emailEnv.monthlyLimit;
  const withEmail = members.filter((m) => emails.has(m.actor_uri)).length;
  const link = groupUrl(group);

  return (
    <ManageShell
      current="groups"
      heading={group.name}
      back={listGroups().length > 1 ? "/manage/groups" : "/manage"}
      action={
        on ? (
          <Link href="/?kind=groups&pane=own" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            See on your page
          </Link>
        ) : undefined
      }
    >
      {(note || !on) && (
        <div className="flex flex-col gap-3">
          {note && <Message bad={note.bad}>{note.text}</Message>}
          {!on && <OffNote>Groups are off, so it isn’t on your page and nobody new can join. Members can still talk.</OffNote>}
        </div>
      )}

      {requests.length + waitingPosts.length > 0 && (
        <Section title="Waiting for you" id="waiting">
          <Rows>
            {requests.map((m) => (
              <MemberRow key={m.actor_uri} member={m} email={emails.get(m.actor_uri)} note="Wants to join">
                <Decision groupId={group.id} actor={m.actor_uri} value="remove" label="Decline" />
                <Decision groupId={group.id} actor={m.actor_uri} value="approve" label="Let in" primary />
              </MemberRow>
            ))}
            {waitingPosts.map((p) => (
              <div key={p.id} className="flex flex-col gap-3 py-4">
                <GroupPostView post={p} now={now} authed />
                <div className="ml-[52px] flex flex-wrap gap-2">
                  <PostDecision groupId={group.id} post={p} value="remove" label="Turn away" />
                  <PostDecision groupId={group.id} post={p} value="approve" label="Let it through" primary />
                </div>
                <p className="ml-[52px] text-xs text-muted-foreground">Letting it through also lets their later posts through.</p>
              </div>
            ))}
          </Rows>
        </Section>
      )}

      <Section title="Members" id="members">
        <Rows>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
            <GroupMark name={group.name} size={44} />
            <span className="min-w-0 flex-1 basis-44">
              <span className={rowTitle}>Invite people</span>
              <span className="mt-0.5 block font-mono text-[13px] break-all text-muted-foreground select-all">{byEmail ? link.replace(/^https?:\/\//, "") : handle}</span>
              <span className={rowHelp}>
                {byEmail ? (
                  <>
                    An email is enough to join. On Mastodon they can also follow <span className="font-mono break-all select-all">{handle}</span>.
                  </>
                ) : (
                  "They join by following this address from their app."
                )}
              </span>
            </span>
            <CopyLink link={byEmail ? link : handle} label={byEmail ? "Copy link" : "Copy"} variant="secondary" />
          </div>
          <article className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3.5">
            <ActorAvatar src={me.avatarUrl} name={me.name} handle={config.displayHandle} size={40} />
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-medium">{me.name || config.displayHandle}</p>
              <p className="text-xs text-muted-foreground">Host</p>
            </div>
          </article>
          {members.map((m) => (
            <MemberRow key={m.actor_uri} member={m} email={emails.get(m.actor_uri)} note={`Joined ${ago(relative(m.joined_at, now))}`}>
              <Options name={m.name || m.handle || "this member"}>
                <Option text={emails.has(m.actor_uri) ? "They’re signed out and their address is deleted. What they wrote stays. They can ask to join again, and won’t be told." : "They stop getting posts and can ask to join again. They won’t be told."}>
                  <Decision groupId={group.id} actor={m.actor_uri} value="remove" label="Remove" />
                </Option>
                <Option text="They can’t join or post again, and their new posts are refused. They won’t be told.">
                  <Decision groupId={group.id} actor={m.actor_uri} value="block" label="Block" destructive />
                </Option>
              </Options>
            </MemberRow>
          ))}
        </Rows>
        {Number.isFinite(room) && (
          <p className="border-t py-4 text-sm text-muted-foreground">
            {full
              ? `Full: ${members.length} members, and your plan has room for ${room}. New people wait here until there’s room.`
              : `${members.length} of ${room} members, besides you.`}
            {full && !hasCommunity() && (
              <>
                {" "}
                <Link href="/settings/features#creator" className="font-medium text-foreground underline underline-offset-4">Creator has room for more</Link>
              </>
            )}
          </p>
        )}
        {members.length === 0 && <p className="border-t py-4 text-sm text-muted-foreground">Nobody else yet. Send the {byEmail ? "link" : "address"} above to the people you want here.</p>}
        {(withEmail > 0 || mailed > 0) && (
          <p className="border-t py-4 text-sm text-muted-foreground">
            {withEmail} {withEmail === 1 ? "member joined" : "members joined"} with an email. {mailed} {mailed === 1 ? "email" : "emails"} sent to them this month
            {monthly != null ? `, of the ${monthly.toLocaleString("en-GB")} you have for everything you send.` : "."}
            {emailsAreShort() && " Most of the month’s emails are used, so members get one a week instead of one a day until next month."}
          </p>
        )}
        {blocked.length > 0 && (
          <details className="border-t pt-3">
            <summary className="w-fit cursor-pointer text-[13.5px] font-medium">Blocked, {blocked.length}</summary>
            <Rows>
              {blocked.map((m) => (
                <MemberRow key={m.actor_uri} member={m} email={emails.get(m.actor_uri)} note="Blocked" />
              ))}
            </Rows>
          </details>
        )}
      </Section>

      <Section title="Shared posts" id="posts">
        {shared.length === 0 ? (
          <Empty>Nothing shared yet.</Empty>
        ) : (
          <Rows>
            {shared.map((p) => (
              <div key={p.id} className="flex items-start gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <GroupPostView post={p} now={now} authed small={p.in_reply_to != null} />
                </div>
                <Options name="this post">
                  {!p.in_reply_to && (
                    <Option text={p.pinned ? "It goes back to its place by date." : "It stays at the top of the group."}>
                      <PostDecision groupId={group.id} post={p} value={p.pinned ? "unpin" : "pin"} label={p.pinned ? "Unpin" : "Pin"} />
                    </Option>
                  )}
                  <Option text={isByEmail(p.actor_uri) || p.local_id ? "It leaves the group for everyone." : "It leaves the group for everyone. It stays on its author’s own profile."}>
                    <PostDecision groupId={group.id} post={p} value="remove" label="Remove" destructive />
                  </Option>
                </Options>
              </div>
            ))}
          </Rows>
        )}
      </Section>

      <FoldedSection id="rules" title="Who can do what" line="Reading, joining and posting">
        <Rows>
          <InstantChoice
            title="Who can read"
            help={{
              public: "Anyone can read what\u2019s shared, on the web too. Members get the posts in their own feed, or an email when there\u2019s something new.",
              members: "Only members, and you let each person in. Emails say who wrote, not what. Private like direct messages, not encrypted.",
            }}
            options={[
              ["public", "Anyone"],
              ["members", "Members only"],
            ]}
            initial={group.visibility}
            save={groupRuleAction.bind(null, group.id, "visibility")}
          />
          {group.visibility !== "members" && (
          <InstantChoice
            title="Joining"
            help={{ open: "Anyone who wants to is a member.", approve: "You let each person in." }}
            options={[
              ["open", "Anyone"],
              ["approve", "People I let in"],
            ]}
            initial={group.join_mode}
            save={groupRuleAction.bind(null, group.id, "join_mode")}
          />
          )}
          <InstantChoice
            title="Posting"
            help={{ members: "Every member can start a conversation.", owner: "Only you start conversations. Members can reply." }}
            options={[
              ["members", "Members"],
              ["owner", "Only me"],
            ]}
            initial={group.post_mode}
            save={groupRuleAction.bind(null, group.id, "post_mode")}
          />
          <InstantSwitch
            title="Check first posts"
            help="You read a new member’s first post before it’s shared. People you let in yourself skip this."
            initial={group.review_first_post === 1}
            save={groupRuleAction.bind(null, group.id, "review_first_post")}
          />
          <InstantSwitch
            title="Weekly issue"
            help="On Mondays the group sends members last week’s best conversations and one quote, like a small magazine. Quiet weeks are skipped."
            initial={weeklyIssueOn(group)}
            save={groupRuleAction.bind(null, group.id, "weekly_issue")}
          />
        </Rows>
      </FoldedSection>

      <FoldedSection id="details" title="About the group" line="Cover, name, subject, rules and language" open={error === "name"}>
        <CoverPicker groupId={group.id} name={group.name} cover={groupCover(group)?.url ?? null} paper={group.cover_media_id ? readPaper(group.cover_paper) : null} />
        <SaveForm key={JSON.stringify([group.name, group.summary, group.rules, group.language])} action={saveGroupAction} className="pt-4">
          <input type="hidden" name="group" value={group.id} />
          <div className="grid gap-1.5">
            <Label htmlFor="group-name">Name</Label>
            <Input id="group-name" name="name" required maxLength={60} defaultValue={group.name} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-summary">What it&rsquo;s about</Label>
            <Textarea id="group-summary" name="summary" rows={2} maxLength={500} defaultValue={group.summary} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-rules">Rules</Label>
            <Textarea id="group-rules" name="rules" rows={3} maxLength={2000} defaultValue={group.rules} />
            <p className="text-xs text-muted-foreground">People see these before they join.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-language">Language</Label>
            <select id="group-language" name="language" defaultValue={group.language} className={`${fieldClass} ${fieldSizes.default}`}>
              {GROUP_LANGUAGES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">The weekly issue and what else the group sends in its own name use this language. Members&rsquo; posts stay as they wrote them.</p>
          </div>
        </SaveForm>
      </FoldedSection>

      <FoldedSection id="close" title="Close the group" line="For good" open={error === "confirm"}>
        <details open={error === "confirm"} className="group py-3.5">
          <summary className="flex min-h-8 cursor-pointer list-none items-start justify-between gap-6">
            <span>
              <span className={rowTitle}>Close {group.name} for good</span>
              <span className={rowHelp}>Members stop getting posts and the address stops working. Posts written on Publik or Mastodon stay on their authors&rsquo; profiles. You can&rsquo;t undo this.</span>
            </span>
            <span className={buttonVariants({ variant: "destructive", size: "sm", className: "group-open:hidden" })}>Close</span>
          </summary>
          <form action={closeGroupAction} className="mt-4 grid gap-1.5">
            <input type="hidden" name="group" value={group.id} />
            <Label htmlFor="group-confirm">
              <span>
                Type <span className="font-mono">{group.id}</span> to close it
              </span>
            </Label>
            <div className="flex gap-2">
              <Input id="group-confirm" name="confirm" required autoComplete="off" autoCapitalize="none" className="font-mono" />
              <Button type="submit" variant="destructive" size="lg">
                Close group
              </Button>
            </div>
          </form>
        </details>
      </FoldedSection>
    </ManageShell>
  );
}

function MemberRow({ member, email, note, children }: { member: GroupMember; /** joined with one: only the host sees it */ email?: EmailMember; note: string; children?: ReactNode }) {
  const who = member.name || member.handle || new URL(member.actor_uri).hostname;
  const href = profileHref(member.handle, member.actor_uri);
  return (
    <article className="flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3.5">
      <ActorAvatar src={member.avatar} name={member.name} handle={member.handle} size={40} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-medium">
          {href ? (
            <Link href={href} className="hover:underline">
              {who}
            </Link>
          ) : (
            who
          )}
        </p>
        <p className="text-xs text-muted-foreground">{note}</p>
        {email && (
          <p className="text-xs break-all text-muted-foreground">
            By email · <span className="select-all">{email.email}</span>
            {email.unreachable === 1 && <span className="font-medium text-destructive"> · Emails don&rsquo;t reach them</span>}
          </p>
        )}
        {member.handle && member.handle !== who && <p className="truncate text-xs text-muted-foreground">{member.handle}</p>}
      </div>
      {children && <div className="flex shrink-0 gap-2">{children}</div>}
    </article>
  );
}

/** What can be done to a member or a post, each with what it means, behind one quiet button. */
function Options({ name, children }: { name: string; children: ReactNode }) {
  return (
    <details className="group/options relative shrink-0">
      <summary className={buttonVariants({ variant: "ghost", size: "sm", className: "cursor-pointer list-none group-open/options:bg-tonal" })}>
        Options<span className="sr-only"> for {name}</span>
      </summary>
      <div className="absolute right-0 z-10 mt-2 flex w-[272px] flex-col divide-y rounded-(--r-media) border bg-card px-4 shadow-lg">{children}</div>
    </details>
  );
}

function Option({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="py-3.5">
      {children}
      <p className="mt-1.5 text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

type Look = { value: string; label: string; primary?: boolean; destructive?: boolean };

function Answer({ value, label, primary = false, destructive = false }: Look) {
  return (
    <Button type="submit" name="decision" value={value} size="sm" variant={primary ? "default" : destructive ? "destructive" : "secondary"}>
      {label}
    </Button>
  );
}

function Decision({ groupId, actor, ...look }: { groupId: string; actor: string } & Look) {
  return (
    <form action={memberAction}>
      <input type="hidden" name="group" value={groupId} />
      <input type="hidden" name="actor" value={actor} />
      <Answer {...look} />
    </form>
  );
}

function PostDecision({ groupId, post, ...look }: { groupId: string; post: GroupPost } & Look) {
  return (
    <form action={postAction}>
      <input type="hidden" name="group" value={groupId} />
      <input type="hidden" name="post" value={post.id} />
      <Answer {...look} />
    </form>
  );
}
