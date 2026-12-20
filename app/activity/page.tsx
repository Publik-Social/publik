import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Bell, UserPlus } from "lucide-react";
import { LikeMark, MentionMark, ReplyMark, RepostMark } from "@/components/icons";
import { answerFollowRequestAction } from "@/app/actions";
import { listFollowRequests, type FollowRequest } from "@/lib/follow-requests";
import { AppHeader } from "@/components/app-header";
import { ActorAvatar } from "@/components/actor-avatar";
import { profileHref } from "@/lib/people-href";
import { MarkActivityRead } from "@/components/mark-activity-read";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { listActivity, type ActivityItem, type ActivityReason } from "@/lib/activity";
import { unreadCount } from "@/lib/social";
import { relative, requestClock } from "@/lib/relative";

const REASON: Record<ActivityReason, { verb: string; icon: typeof LikeMark; tint: string }> = {
  reply: { verb: "replied to your post", icon: ReplyMark, tint: "bg-highlight" },
  mention: { verb: "mentioned you", icon: MentionMark, tint: "bg-highlight" },
  boost: { verb: "reposted your post", icon: RepostMark, tint: "bg-highlight" },
  like: { verb: "liked your post", icon: LikeMark, tint: "bg-highlight" },
};

/**
 * Activity (team review 2026-12-19): public reactions to her — replies to
 * her posts, mentions, boosts, likes. Distinct from the Inbox (DMs).
 * Opening it reads it; unread rows keep their highlight for this view.
 */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { error } = await searchParams;
  const now = requestClock();
  const items = listActivity();
  const requests = listFollowRequests();
  const hasUnread = items.some((i) => i.read_at == null);

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      {/* activity badge is 0 here: you're looking at it */}
      <AppHeader handle={config.displayHandle} me={getProfile()} current="activity" unread={unreadCount()} activity={0} authed />
      <MarkActivityRead when={hasUnread} />
      <div className="pane-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              aria-label="Back home"
              className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-5" />
            </Link>
            <div>
              <h1 className="font-display text-[30px] leading-none tracking-[-0.022em]">Activity</h1>
              <p className="text-xs text-muted-foreground">Replies, mentions, reposts and likes of your posts</p>
            </div>
          </div>

          {requests.length > 0 && (
            <section className="surface overflow-hidden" aria-label="Follow requests">
              <h2 className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold">
                <UserPlus className="size-4 text-highlight" strokeWidth={1.5} />
                Follow requests
                <span className="rounded-full bg-tile px-2 py-0.5 text-xs text-highlight">
                  {requests.length}
                </span>
              </h2>
              {error === "request" && (
                <p className="border-b bg-destructive/5 px-4 py-2 text-xs text-destructive">
                  Couldn&apos;t reach their server — the request is still here, try again.
                </p>
              )}
              <div className="divide-y">
                {requests.map((r) => (
                  <RequestRow key={r.actor_uri} req={r} now={now} />
                ))}
              </div>
            </section>
          )}

          {items.length === 0 && requests.length === 0 ? (
            <div className="surface flex flex-col items-center px-6 py-16 text-center">
              <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Bell className="size-5" />
              </span>
              <p className="text-sm font-medium">No activity yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                When someone replies to, mentions, reposts or likes your posts, it shows up here.
              </p>
            </div>
          ) : items.length === 0 ? null : (
            <section className="surface divide-y overflow-hidden" aria-label="Activity">
              {items.map((item) => (
                <ActivityRow key={item.id} item={item} now={now} />
              ))}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

function RequestRow({ req, now }: { req: FollowRequest; now: number }) {
  const who = req.name || req.handle || new URL(req.actor_uri).hostname;
  const href = profileHref(req.handle, req.actor_uri);
  return (
    <article className="flex items-center gap-3 px-4 py-3">
      <ActorAvatar src={req.avatar} name={req.name} handle={req.handle} size={42} />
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
        <p className="truncate text-[13.5px] text-muted-foreground">
          {req.handle} · {relative(req.created_at, now)}
        </p>
      </div>
      <form action={answerFollowRequestAction} className="flex shrink-0 gap-2">
        <input type="hidden" name="actor" value={req.actor_uri} />
        <button
          name="decision"
          value="reject"
          className="h-8 rounded-lg border px-3.5 text-[13.5px] font-medium transition-colors hover:bg-muted"
        >
          Decline
        </button>
        <button
          name="decision"
          value="accept"
          className="h-8 rounded-lg bg-primary px-3.5 text-[13.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          Accept
        </button>
      </form>
    </article>
  );
}

function ActivityRow({ item, now }: { item: ActivityItem; now: number }) {
  const { verb, icon: Icon, tint } = REASON[item.reason];
  const isNew = item.read_at == null;
  const who = item.actor_name ?? item.actor_handle ?? new URL(item.actor_uri).hostname;
  const said = item.reason === "reply" || item.reason === "mention" ? item.content : null;
  const excerpt = item.post ? (item.post.title ?? item.post.body).slice(0, 140) : null;

  return (
    <article className={`relative flex gap-3 px-4 py-3.5 ${isNew ? "bg-primary/[0.04]" : ""}`}>
      {isNew && <span aria-label="New" className="absolute top-1/2 left-1.5 size-1.5 -translate-y-1/2 rounded-full bg-primary" />}
      <span className="relative h-fit shrink-0">
        <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={42} />
        <span className={`absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full text-highlight-foreground ring-2 ring-card ${tint}`}>
          <Icon className="size-3" strokeWidth={2.2} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] leading-5">
          {profileHref(item.actor_handle, item.actor_uri) ? (
            <Link href={profileHref(item.actor_handle, item.actor_uri)!} className="font-semibold hover:underline">
              {who}
            </Link>
          ) : (
            <span className="font-semibold">{who}</span>
          )}{" "}
          <span className="text-muted-foreground">{verb}</span>
          <span className="text-muted-foreground"> · {item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
        </p>
        {said && <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-[1.5]">{said}</p>}
        {item.post && excerpt && (
          <Link
            href={item.post.slug ? `/a/${item.post.slug}` : `/posts/${item.post.id}`}
            className="mt-2 block truncate rounded-xl bg-muted/60 px-3 py-2 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted"
          >
            {excerpt || "Your post"}
          </Link>
        )}
        {item.object_uri && /^https?:\/\//.test(item.object_uri) && said && (
          <a href={item.object_uri} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block text-xs text-muted-foreground hover:text-foreground">
            Open original ↗
          </a>
        )}
      </div>
    </article>
  );
}
