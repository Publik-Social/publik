import { Fragment } from "react";
import Link from "next/link";
import { draftHref } from "@/lib/shared-drafts";
import { SensitiveFold } from "@/components/sensitive-fold";
import { redirect } from "next/navigation";
import { ArrowUpCircle, Bell, Megaphone, MoveRight, ShieldAlert, UserPlus, Users } from "lucide-react";
import { LikeMark, MentionMark, ReplyMark, RepostMark } from "@/components/icons";
import { answerFollowRequestAction } from "@/app/actions";
import { memberAction } from "@/app/groups/actions";
import { listFollowRequests, type FollowRequest } from "@/lib/follow-requests";
import { finishReminderAction } from "@/app/invite/post/actions";
import { reminderDue } from "@/lib/telling";
import { updateLaterAction } from "@/app/settings/account/actions";
import { REPO_URL, updateDue } from "@/lib/version";
import { listGroupsWaiting } from "@/lib/waiting";
import { Hers } from "@/components/commenting";
import { countWaitingIntroductions } from "@/lib/introductions";
import { newComments, type CommentForHer } from "@/lib/comments";
import type { Group, GroupMember, GroupPost } from "@/lib/groups";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import { ActorAvatar } from "@/components/actor-avatar";
import { profileHref } from "@/lib/people-href";
import { MarkActivityRead } from "@/components/mark-activity-read";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { listActivity, type ActivityItem, type ActivityReason } from "@/lib/activity";
import { unreadCount } from "@/lib/social";
import { relative, requestClock } from "@/lib/relative";
import { withoutLeadingMentions } from "@/lib/text";
import { groupOfPost, type JoinedGroup } from "@/lib/joined-groups";
import { WROTE } from "@/lib/group-words";
import { emailMemberOf } from "@/lib/groups-by-email";

/** The group a reply came through (a reply to her post in a group), so Reply goes back the same way and says so. */
function remoteGroup(objectUri: string | null | undefined): JoinedGroup | null {
  return objectUri && /^https?:\/\//.test(objectUri) ? groupOfPost(objectUri) : null;
}
import { FilterTabs } from "@/components/filter-tabs";
import { ActivityReply } from "@/components/activity-reply";
import { ProfileFollowButton } from "@/components/profile-follow-button";
import { followingStates, type FollowState } from "@/lib/followers";
import { buttonVariants } from "@/components/ui/button";

const REASON: Record<ActivityReason, { icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = {
  reply: { icon: ReplyMark },
  mention: { icon: MentionMark },
  boost: { icon: RepostMark },
  like: { icon: LikeMark },
  follow: { icon: UserPlus },
  move: { icon: MoveRight },
  arrive: { icon: UserPlus },
};

/**
 * Activity: public reactions to her — replies to
 * her posts, mentions, boosts, likes. Distinct from the Inbox (DMs).
 * Opening it reads it; unread rows keep their highlight for this view.
 */
type Show = "all" | "talk" | "reactions" | "follows";
const TALK: ActivityReason[] = ["reply", "mention"];
const REACTIONS: ActivityReason[] = ["like", "boost"];

/** Likes and reposts of one post, by one or more people, shown as one row. */
type Row =
  | { type: "talk"; item: ActivityItem }
  | { type: "follow"; item: ActivityItem }
  | { type: "follows"; items: ActivityItem[] }
  | { type: "move"; item: ActivityItem }
  | { type: "arrive"; item: ActivityItem }
  | { type: "reaction"; reason: "like" | "boost"; items: ActivityItem[] };

/** Reactions to the same post (same reason) collapse into the first row that has them. */
/** more new followers than this share one row */
const FOLLOWS_APART = 5;

function rowsOf(items: ActivityItem[], foldFollows: boolean): Row[] {
  const rows: Row[] = [];
  const follows = items.filter((i) => i.reason === "follow");
  const fold = foldFollows && follows.length > FOLLOWS_APART;
  const byKey = new Map<string, Row & { type: "reaction" }>();
  for (const item of items) {
    if (item.reason === "like" || item.reason === "boost") {
      const key = `${item.reason}:${item.post?.id ?? item.object_uri ?? item.id}`;
      const row = byKey.get(key);
      if (row) row.items.push(item);
      else {
        const fresh = { type: "reaction" as const, reason: item.reason, items: [item] };
        byKey.set(key, fresh);
        rows.push(fresh);
      }
    } else if (item.reason === "follow" && fold) {
      if (item === follows[0]) rows.push({ type: "follows", items: follows });
    } else if (item.reason === "follow" || item.reason === "move" || item.reason === "arrive") rows.push({ type: item.reason, item });
    else rows.push({ type: "talk", item });
  }
  return rows;
}

/**
 * Activity: public reactions to her — replies to
 * her posts, mentions, boosts, likes. Distinct from the Inbox (DMs).
 * Opening it reads it; unread rows keep their highlight for this view.
 *
 * Replies and mentions read as conversation (their words
 * in the reading serif, answerable in place); likes and reposts of the same
 * post fold into one line; "New" and "Earlier" instead of one long list.
 */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ error?: string; show?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { error, show: showParam } = await searchParams;
  const show: Show = showParam === "talk" || showParam === "reactions" || showParam === "follows" ? showParam : "all";
  const now = requestClock();
  const all = listActivity();
  const requests = listFollowRequests();
  const groupsWaiting = listGroupsWaiting();
  const comments = newComments();
  const introduced = countWaitingIntroductions();
  const reminder = reminderDue();
  const update = updateDue();
  const UpdateIcon = update?.security ? ShieldAlert : ArrowUpCircle;
  const groupsCount = groupsWaiting.reduce((n, w) => n + w.joins.length + w.posts.length, 0);
  const unreadItems = all.filter((i) => i.read_at == null).length + comments.filter((c) => !c.waiting && c.read_at == null).length;
  const items = all.filter((i) =>
    show === "all" ? true : show === "talk" ? TALK.includes(i.reason) : show === "reactions" ? REACTIONS.includes(i.reason) : i.reason === "follow",
  );
  const followsCount = all.filter((i) => i.reason === "follow").length;
  // whether she already follows each person here, for the Follow back buttons
  const back = followingStates();
  const fresh = rowsOf(items.filter((i) => i.read_at == null), show !== "follows");
  const earlier = rowsOf(items.filter((i) => i.read_at != null), show !== "follows");

  return (
    <main className="min-h-screen pb-24">
      {/* activity badge is 0 here: you're looking at it */}
      <AppHeader handle={config.displayHandle} me={getProfile()} current="activity" unread={unreadCount()} activity={0} authed back="/" folio={{ section: "Activity" }} />
      <MarkActivityRead when={unreadItems > 0} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Activity" aside={unreadItems > 0 ? `${unreadItems} new` : undefined} />
        <div className={`${measure} flex flex-col gap-7 pt-3 sm:pt-4`}>
          {all.length > 0 && (
            <FilterTabs
              label="Show"
              items={[
                { href: "/activity", label: "All", active: show === "all" },
                { href: "/activity?show=talk", label: "Replies", active: show === "talk" },
                { href: "/activity?show=reactions", label: "Likes", active: show === "reactions" },
                ...(followsCount > 0 ? [{ href: "/activity?show=follows", label: "Followers", active: show === "follows" }] : []),
              ]}
            />
          )}

          {/* what waits for her answer is under All: a tab holds only what it is named for */}
          {show === "all" && update && (
            <section className="flex flex-wrap items-center gap-x-3 gap-y-3 rounded-(--r-panel) bg-card p-4 ring-1 ring-border sm:px-5" aria-label="New version of Publik">
              <UpdateIcon aria-hidden className="size-4 shrink-0 text-highlight" strokeWidth={1.5} />
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-[14.5px] font-semibold">{update.security ? "A security fix for your Publik" : "A new version of Publik"}</p>
                <p className="text-[13.5px] text-muted-foreground">
                  {update.security ? `Version ${update.latest} closes a security hole. Update as soon as you can.` : `Version ${update.latest} is out. You have ${update.current}.`}{" "}
                  <a href={update.notesUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">
                    What&rsquo;s new
                  </a>
                </p>
              </div>
              <form action={updateLaterAction} className="flex gap-2">
                <button className={buttonVariants({ variant: "secondary", size: "sm" })}>Later</button>
                <a href={`${REPO_URL}#updating`} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
                  How to update
                </a>
              </form>
            </section>
          )}

          {show === "all" && reminder && (
            <section className="flex flex-wrap items-center gap-x-3 gap-y-3 rounded-(--r-panel) bg-card p-4 ring-1 ring-border sm:px-5" aria-label="Your reminder">
              <Megaphone aria-hidden className="size-4 shrink-0 text-highlight" strokeWidth={1.5} />
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-[14.5px] font-semibold">{reminder.title}</p>
                <p className="text-[13.5px] text-muted-foreground">{reminder.help}</p>
              </div>
              <form action={finishReminderAction.bind(null, reminder.step)} className="flex gap-2">
                <button className={buttonVariants({ variant: "secondary", size: "sm" })}>Done</button>
                <Link href="/invite/post" className={buttonVariants({ size: "sm" })}>
                  Open
                </Link>
              </form>
            </section>
          )}

          {show === "all" && requests.length > 0 && (
            <section className="rounded-(--r-panel) bg-card p-2 ring-1 ring-border" aria-label="Follow requests">
              <h2 className="flex items-center gap-2 px-3 pt-2 pb-1 text-sm font-semibold">
                <UserPlus className="size-4 text-highlight" strokeWidth={1.5} />
                Follow requests
                <span className="rounded-full bg-tile px-2 py-0.5 text-xs text-highlight">{requests.length}</span>
              </h2>
              {error === "request" && (
                <p className="mx-3 my-1 rounded-lg bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  Couldn&apos;t reach their server — the request is still here, try again.
                </p>
              )}
              <div className="flex flex-col">
                {requests.map((r) => (
                  <RequestRow key={r.actor_uri} req={r} now={now} back={back.get(r.actor_uri) ?? "none"} />
                ))}
              </div>
            </section>
          )}

          {error === "group" && (
            <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
              Your answer is saved, but their server couldn&apos;t be reached to tell them.
            </p>
          )}
          {error === "full" && (
            <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
              That group is full, so they&apos;re still waiting. Remove a member first, or see your plan in Settings.
            </p>
          )}
          {show === "all" && groupsCount > 0 && (
            <section className="rounded-(--r-panel) bg-card p-2 ring-1 ring-border" aria-label="Waiting in your groups">
              <h2 className="flex items-center gap-2 px-3 pt-2 pb-1 text-sm font-semibold">
                <Users className="size-4 text-highlight" strokeWidth={1.5} />
                Waiting in your groups
                <span className="rounded-full bg-tile px-2 py-0.5 text-xs text-highlight">{groupsCount}</span>
              </h2>
              <div className="flex flex-col">
                {groupsWaiting.map(({ group, joins, posts }) => (
                  <Fragment key={group.id}>
                    {joins.map((m) => (
                      <JoinRow key={m.actor_uri} group={group} member={m} now={now} />
                    ))}
                    {posts.map((p) => (
                      <WaitingPostRow key={p.id} group={group} post={p} now={now} />
                    ))}
                  </Fragment>
                ))}
              </div>
            </section>
          )}

          {(show === "all" || show === "talk") && introduced > 0 && (
            <p className="surface px-5 py-4 text-[14.5px]">
              {introduced === 1 ? "A reader has introduced you." : `${introduced} readers have introduced you.`}{" "}
              <Link href="/manage/email/introductions" className="font-medium underline underline-offset-4">
                Read what they wrote
              </Link>
            </p>
          )}
          {(show === "all" || show === "talk") && comments.length > 0 && (
            <section className="rounded-(--r-panel) bg-card px-4 pt-4 pb-1 ring-1 ring-border sm:px-5" aria-label="Comments on your essays">
              <h2 className="font-serif text-[22px] leading-[26px] tracking-[-0.015em]">Comments on your essays</h2>
              {comments.map((c) => (
                <EssayCommentRow key={c.id} comment={c} now={now} />
              ))}
            </section>
          )}

          {all.length === 0 && comments.length === 0 && introduced === 0 && requests.length === 0 && groupsCount === 0 && !reminder && !update ? (
            <div className="flex flex-col items-center rounded-(--r-panel) bg-card px-6 py-16 text-center ring-1 ring-border">
              <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Bell className="size-5" />
              </span>
              <p className="text-sm font-medium">No activity yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                When someone follows you, replies to you, tags you, reposts or likes your posts, it shows up here.
              </p>
            </div>
          ) : items.length === 0 ? (
            all.length > 0 && (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {show === "talk" ? "No replies or mentions yet." : show === "follows" ? "No new followers yet." : "No likes or reposts yet."}
              </p>
            )
          ) : (
            <>
              {fresh.length > 0 && <ActivitySection label="New" rows={fresh} now={now} back={back} />}
              {earlier.length > 0 && <ActivitySection label={fresh.length > 0 ? "Earlier" : null} rows={earlier} now={now} back={back} />}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function ActivitySection({ label, rows, now, back }: { label: string | null; rows: Row[]; now: number; back: Map<string, FollowState> }) {
  return (
    <section aria-label={label ?? "Activity"} className="flex flex-col gap-1">
      {label && (
        <h2 className="px-3 pb-1 font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">{label}</h2>
      )}
      {rows.map((row) =>
        row.type === "talk" ? (
          <TalkRow key={row.item.id} item={row.item} now={now} />
        ) : row.type === "follows" ? (
          <FollowsRow key="follows" items={row.items} now={now} />
        ) : row.type === "move" ? (
          <MoveRow key={row.item.id} item={row.item} now={now} state={back.get(row.item.actor_uri) ?? "none"} />
        ) : row.type === "arrive" ? (
          <ArriveRow key={row.item.id} item={row.item} now={now} back={back.get(row.item.actor_uri) ?? "none"} />
        ) : row.type === "follow" ? (
          <FollowRow key={row.item.id} item={row.item} now={now} back={back.get(row.item.actor_uri) ?? "none"} />
        ) : (
          <ReactionRow key={row.items[0].id} reason={row.reason} items={row.items} now={now} />
        ),
      )}
    </section>
  );
}

/** A reader's comment on an essay: the words it's about, theirs, and her answer in place. */
function EssayCommentRow({ comment: c, now }: { comment: CommentForHer; now: number }) {
  return (
    <article className="border-b py-5 last:border-b-0">
      {c.quote && (
        <p className="mb-2 line-clamp-2 font-serif text-[16px] leading-[1.6] text-ink-2">
          <span className="rounded-[5px] bg-mark box-decoration-clone px-1 py-0.5">{c.quote}</span>
        </p>
      )}
      <p className="font-serif text-[21px] leading-[1.35] tracking-[-0.01em] break-words whitespace-pre-line">{c.words}</p>
      <p className="mt-2 text-[14px] leading-5">
        <span className="font-medium">{c.name}</span>{" "}
        <span className="text-muted-foreground">
          {c.draft ? "on your draft" : "on"} <Link href={c.draft ? (draftHref(c.post_id) ?? `/write/${c.post_id}`) : `/a/${c.slug}#c-${c.id}`} className="font-medium text-foreground hover:underline">{c.title || "Untitled"}</Link> · {relative(c.at, now)}
        </span>
      </p>
      {c.email && c.waiting && <p className="mt-0.5 text-[13.5px] text-muted-foreground">{c.email} · their first comment</p>}
      {c.answer && <p className="mt-3 border-l-2 border-highlight pl-3.5 font-serif text-[17px] leading-[1.45] break-words whitespace-pre-line text-ink-2">{c.answer}</p>}
      <Hers comment={c} essay={c.post_id} />
    </article>
  );
}

function RequestRow({ req, now, back }: { req: FollowRequest; now: number; back: FollowState }) {
  const who = req.name || req.handle || new URL(req.actor_uri).hostname;
  const href = profileHref(req.handle, req.actor_uri);
  return (
    <article className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-3 py-3">
      <ActorAvatar src={req.avatar} name={req.name} handle={req.handle} size={42} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-[14.5px] leading-5">
          {href ? (
            <Link href={href} className="font-semibold hover:underline">
              {who}
            </Link>
          ) : (
            <span className="font-semibold">{who}</span>
          )}
        </p>
        <p className="truncate text-[13.5px] text-muted-foreground">
          {req.handle} · {relative(req.created_at, now)}
        </p>
      </div>
      <form action={answerFollowRequestAction} className="flex shrink-0 flex-wrap justify-end gap-2 max-sm:w-full max-sm:pl-[54px]">
        <input type="hidden" name="actor" value={req.actor_uri} />
        <button
          name="decision"
          value="reject"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          Decline
        </button>
        {back === "none" ? (
          <>
            <button
              name="decision"
              value="accept"
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Accept
            </button>
            <button
              name="decision"
              value="accept-follow"
              className={buttonVariants({ size: "sm" })}
            >
              Accept and follow back
            </button>
          </>
        ) : (
          <button
            name="decision"
            value="accept"
            className={buttonVariants({ size: "sm" })}
          >
            Accept
          </button>
        )}
      </form>
    </article>
  );
}

/** Someone waiting in one of her groups: who, what they want, and the answer. */
function WaitingRow({ person, what, group, at, now, children }: {
  person: { uri: string; name: string | null; handle: string | null; avatar: string | null };
  what: string;
  group: Group;
  at: string;
  now: number;
  children: React.ReactNode;
}) {
  const who = person.name || person.handle || new URL(person.uri).hostname;
  const href = profileHref(person.handle, person.uri);
  return (
    <article className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-3 py-3">
      <ActorAvatar src={person.avatar} name={person.name} handle={person.handle} size={42} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-[14.5px] leading-5">
          {href ? (
            <Link href={href} className="font-semibold hover:underline">
              {who}
            </Link>
          ) : (
            <span className="font-semibold">{who}</span>
          )}{" "}
          <span className="text-muted-foreground">{what}</span>{" "}
          <Link href={`/manage/groups/${group.id}#waiting`} className="font-semibold hover:underline">
            {group.name}
          </Link>
        </p>
        <p className="truncate text-[13.5px] text-muted-foreground">
          {[person.handle, relative(at, now)].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-2 max-sm:w-full max-sm:pl-[54px]">{children}</div>
    </article>
  );
}

function JoinRow({ group, member, now }: { group: Group; member: GroupMember; now: number }) {
  const email = emailMemberOf(group.id, member.actor_uri)?.email;
  return (
    <WaitingRow
      person={{ uri: member.actor_uri, name: member.name, handle: email ? `By email · ${email}` : member.handle, avatar: member.avatar }}
      what="wants to join"
      group={group}
      at={member.joined_at}
      now={now}
    >
      <form action={memberAction} className="flex gap-2">
        <input type="hidden" name="from" value="activity" />
        <input type="hidden" name="group" value={group.id} />
        <input type="hidden" name="actor" value={member.actor_uri} />
        <button name="decision" value="remove" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          Decline
        </button>
        <button name="decision" value="approve" className={buttonVariants({ size: "sm" })}>
          Let in
        </button>
      </form>
    </WaitingRow>
  );
}

/** A waiting post is answered where it can be read whole: the group's manage page. */
function WaitingPostRow({ group, post, now }: { group: Group; post: GroupPost; now: number }) {
  return (
    <WaitingRow
      person={{ uri: post.actor_uri, name: post.actor_name, handle: post.actor_handle, avatar: post.actor_avatar }}
      what="posted in"
      group={group}
      at={post.published_at}
      now={now}
    >
      <Link href={`/manage/groups/${group.id}#waiting`} className={buttonVariants({ size: "sm" })}>
        Read and answer
      </Link>
    </WaitingRow>
  );
}

/** "your note", "your essay": what of hers this is about. */
function yourPost(post: ActivityItem["post"]): string {
  if (!post) return "your post";
  return post.kind === "article" ? "your essay" : post.kind === "story" ? "your story" : post.kind === "photo" ? "your photo" : post.kind === "video" ? "your video" : post.kind === "episode" ? "your episode" : "your note";
}

function postHref(post: NonNullable<ActivityItem["post"]>): string {
  return post.slug ? `/a/${post.slug}` : `/posts/${post.id}`;
}

function Who({ item }: { item: ActivityItem }) {
  const who = item.actor_name ?? item.actor_handle ?? new URL(item.actor_uri).hostname;
  const href = item.actor_handle ? profileHref(item.actor_handle, item.actor_uri) : null;
  return href ? (
    <Link href={href} className="font-semibold hover:underline">
      {who}
    </Link>
  ) : (
    <span className="font-semibold">{who}</span>
  );
}

function rowClass(isNew: boolean) {
  return `relative flex gap-3 rounded-2xl px-3 py-3.5 transition-colors ${isNew ? "bg-tile/70" : "hover:bg-muted/50"}`;
}

function ReasonAvatar({ item, reason }: { item: ActivityItem; reason: ActivityReason }) {
  const { icon: Icon } = REASON[reason];
  return (
    <span className="relative h-fit shrink-0">
      <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={40} />
      <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-highlight text-highlight-foreground ring-2 ring-background">
        <Icon className="size-3" strokeWidth={2.2} />
      </span>
    </span>
  );
}

/** A reply or a mention: who, their words in the reading serif, what it answers, Reply in place. */
function TalkRow({ item: row, now }: { item: ActivityItem; now: number }) {
  const isNew = row.read_at == null;
  const group = remoteGroup(row.object_uri);
  // someone who joined with an email answers through the group: "Lea wrote:" and then their words
  const wrote = group && row.actor_uri === group.actorUri ? WROTE.exec(row.content ?? "") : null;
  const item = wrote ? { ...row, actor_name: wrote[1], actor_handle: null, actor_avatar: null, content: (row.content ?? "").slice(wrote[0].length) } : row;
  // a reply in a group starts with the group's address as well as hers
  const said = item.content ? withoutLeadingMentions(item.content, [config.handle, ...(group ? [group.handle] : [])]) : null;
  const verb = `${item.reason === "reply" ? `replied to ${yourPost(item.post)}` : "mentioned you"}${group ? ` in ${group.name ?? group.handle}` : ""}`;
  const remote = item.object_uri && /^https?:\/\//.test(item.object_uri) ? item.object_uri : null;
  const excerpt = item.post ? (item.post.title ?? item.post.body).trim() : "";

  return (
    <article className={rowClass(isNew)}>
      <ReasonAvatar item={item} reason={item.reason} />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] leading-5">
          <Who item={item} /> <span className="text-muted-foreground">{verb}</span>
          <Time at={item.occurred_at} now={now} isNew={isNew} />
        </p>
        {said &&
          (() => {
            const words = <p className="mt-1.5 font-serif text-[17px] leading-[1.5] whitespace-pre-line break-words">{said}</p>;
            return item.warning ? <SensitiveFold warning={item.warning}>{words}</SensitiveFold> : words;
          })()}
        {item.post && (
          <Link
            href={postHref(item.post)}
            className="mt-2.5 flex items-baseline gap-2 rounded-xl bg-card px-3 py-2 text-[13.5px] text-muted-foreground ring-1 ring-border transition-colors hover:text-foreground"
          >
            <span className="shrink-0 font-mono text-[10.5px] tracking-[0.06em] uppercase">You</span>
            <span className="truncate">{excerpt || "Your post"}</span>
          </Link>
        )}
        {remote && (
          <ActivityReply objectUri={remote} handle={item.actor_handle} group={group}>
            {item.post ? (
              <Link href={`/posts/${item.post.id}`} className="flex h-8 items-center rounded-lg px-2 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                See the conversation
              </Link>
            ) : (
              <a href={remote} target="_blank" rel="noopener noreferrer" className="flex h-8 items-center rounded-lg px-2 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                Open original
              </a>
            )}
          </ActivityReply>
        )}
      </div>
    </article>
  );
}

/** Someone started following her: who, where they are, and Follow back. */
function FollowRow({ item, now, back }: { item: ActivityItem; now: number; back: FollowState }) {
  const isNew = item.read_at == null;
  return (
    <article className={`${rowClass(isNew)} items-center`}>
      <ReasonAvatar item={item} reason="follow" />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] leading-5">
          <Who item={item} /> <span className="text-muted-foreground">followed you</span>
          <Time at={item.occurred_at} now={now} isNew={isNew} />
        </p>
        {item.actor_handle && <p className="mt-0.5 truncate text-[13.5px] text-muted-foreground">{item.actor_handle}</p>}
      </div>
      <ProfileFollowButton actorUri={item.actor_uri} initial={back} locked={false} small followLabel="Follow back" />
    </article>
  );
}

/** A friend she invited has set up a Publik, or the friend who invited her (lib/arrivals). */
function ArriveRow({ item, now, back }: { item: ActivityItem; now: number; back: FollowState }) {
  const isNew = item.read_at == null;
  return (
    <article className={`${rowClass(isNew)} items-center`}>
      <ReasonAvatar item={item} reason="arrive" />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] leading-5">
          <Who item={item} /> <span className="text-muted-foreground">{item.content === "invited" ? "invited you" : "has a Publik now"}</span>
          <Time at={item.occurred_at} now={now} isNew={isNew} />
        </p>
        {item.actor_handle && <p className="mt-0.5 truncate text-[13.5px] text-muted-foreground">{item.actor_handle}</p>}
      </div>
      <ProfileFollowButton actorUri={item.actor_uri} initial={back} locked={false} small followLabel="Follow" />
    </article>
  );
}

/** Many new followers at once, as when they come along from Mastodon: one row. */
function FollowsRow({ items, now }: { items: ActivityItem[]; now: number }) {
  const isNew = items[0].read_at == null;
  return (
    <article className={`${rowClass(isNew)} items-center`}>
      <ReasonAvatar item={items[0]} reason="follow" />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] leading-5">
          <Who item={items[0]} /> <span className="text-muted-foreground">and {items.length - 1} others followed you</span>
          <Time at={items[0].occurred_at} now={now} isNew={isNew} />
        </p>
        <Link href="/activity?show=follows" className="mt-0.5 inline-block text-[13.5px] text-muted-foreground hover:text-foreground">
          See them all
        </Link>
      </div>
    </article>
  );
}

/** Someone she follows has a new address, and she follows them there (lib/moves). */
function MoveRow({ item, now, state }: { item: ActivityItem; now: number; state: FollowState }) {
  const isNew = item.read_at == null;
  return (
    <article className={`${rowClass(isNew)} items-center`}>
      <ReasonAvatar item={item} reason="move" />
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] leading-5">
          <Who item={item} /> <span className="text-muted-foreground">has a new full username</span>
          <Time at={item.occurred_at} now={now} isNew={isNew} />
        </p>
        <p className="mt-0.5 truncate text-[13.5px] text-muted-foreground">{item.actor_handle}</p>
        {state !== "none" && (
          <p className="mt-0.5 text-[13.5px] text-muted-foreground">
            {state === "pending" ? "You've asked to follow them there. They approve followers themselves." : "You follow them there now, so you won't miss anything."}
          </p>
        )}
      </div>
    </article>
  );
}

/** Likes or reposts of one post: up to three faces, the names, the post. */
function ReactionRow({ reason, items, now }: { reason: "like" | "boost"; items: ActivityItem[]; now: number }) {
  const first = items[0];
  const isNew = items.some((i) => i.read_at == null);
  const verb = reason === "like" ? "liked" : "reposted";
  const others = items.length - 1;
  const excerpt = first.post ? (first.post.title ?? first.post.body).trim() : "";
  const { icon: Icon } = REASON[reason];

  return (
    <article className={rowClass(isNew)}>
      {others === 0 ? (
        <ReasonAvatar item={first} reason={reason} />
      ) : (
        <span className="relative flex h-fit w-10 shrink-0 justify-center pt-0.5">
          <span className="flex size-8 items-center justify-center rounded-full bg-tile text-highlight">
            <Icon className="size-4" strokeWidth={1.8} />
          </span>
        </span>
      )}
      <div className="min-w-0 flex-1">
        {others > 0 && (
          <div className="mb-1.5 flex -space-x-1.5">
            {items.slice(0, 5).map((i) => (
              <span key={i.id} className="rounded-[var(--av-r)] ring-2 ring-background">
                <ActorAvatar src={i.actor_avatar} name={i.actor_name} handle={i.actor_handle} size={28} />
              </span>
            ))}
          </div>
        )}
        <p className="text-[14.5px] leading-5">
          <Who item={first} />
          {others === 1 && (
            <>
              {" "}and <Who item={items[1]} />
            </>
          )}
          {others > 1 && <span> and {others} others</span>}{" "}
          <span className="text-muted-foreground">
            {verb} {yourPost(first.post)}
          </span>
          <Time at={first.occurred_at} now={now} isNew={isNew} />
        </p>
        {first.post && excerpt && (
          <Link href={postHref(first.post)} className="mt-1 block truncate text-[13.5px] text-muted-foreground hover:text-foreground">
            {excerpt}
          </Link>
        )}
      </div>
    </article>
  );
}

function Time({ at, now, isNew }: { at: string | null; now: number; isNew: boolean }) {
  return (
    <span className="whitespace-nowrap text-muted-foreground">
      {" "}
      · {at ? relative(at, now) : ""}
      {isNew && <span aria-label="New" className="ml-1.5 inline-block size-1.5 -translate-y-px rounded-full bg-highlight align-middle" />}
    </span>
  );
}
