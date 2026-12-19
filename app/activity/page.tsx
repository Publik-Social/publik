import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, AtSign, Bell, Heart, MessageCircle, Repeat2 } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { ActorAvatar } from "@/components/actor-avatar";
import { profileHref } from "@/lib/people-href";
import { MarkActivityRead } from "@/components/mark-activity-read";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { listActivity, type ActivityItem, type ActivityReason } from "@/lib/activity";
import { unreadCount } from "@/lib/social";
import { relative, requestClock } from "@/lib/relative";

const REASON: Record<ActivityReason, { verb: string; icon: typeof Heart; tint: string }> = {
  reply: { verb: "replied to your post", icon: MessageCircle, tint: "bg-sky-500" },
  mention: { verb: "mentioned you", icon: AtSign, tint: "bg-primary" },
  boost: { verb: "boosted your post", icon: Repeat2, tint: "bg-emerald-500" },
  like: { verb: "liked your post", icon: Heart, tint: "bg-rose-500" },
};

/**
 * Activity (team review 2026-12-19): public reactions to her — replies to
 * her posts, mentions, boosts, likes. Distinct from the Inbox (DMs).
 * Opening it reads it; unread rows keep their highlight for this view.
 */
export default async function ActivityPage() {
  if (!(await isAuthed())) redirect("/login");
  const now = requestClock();
  const items = listActivity();
  const hasUnread = items.some((i) => i.read_at == null);

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      {/* activity badge is 0 here: you're looking at it */}
      <AppHeader handle={config.displayHandle} unread={unreadCount()} activity={0} authed />
      <MarkActivityRead when={hasUnread} />
      <div className="pane-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              aria-label="Back home"
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-5" />
            </Link>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Activity</h1>
              <p className="text-xs text-muted-foreground">Replies, mentions, boosts and likes of your posts</p>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="surface flex flex-col items-center px-6 py-16 text-center">
              <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Bell className="size-5" />
              </span>
              <p className="text-sm font-medium">No activity yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                When someone replies to, mentions, boosts or likes your posts, it shows up here.
              </p>
            </div>
          ) : (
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
        <span className={`absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full text-white ring-2 ring-card ${tint}`}>
          <Icon className="size-3" strokeWidth={2.5} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] leading-5">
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
            href={`/posts/${item.post.id}`}
            className="mt-2 block truncate rounded-xl bg-muted/60 px-3 py-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted"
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
