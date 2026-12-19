import Link from "next/link";
import { ArrowLeft, CheckCheck, ExternalLink, Lock, Mail } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { markInboxReadAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { requestClock, relative } from "@/lib/relative";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { listInboxItems, type InboxItem } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

export default async function InboxPage() {
  if (!(await isAuthed())) redirect("/login");
  const now = requestClock();
  // The inbox is for what is addressed to you — direct messages (2026-12-19).
  const all = listInboxItems();
  const items = all.filter((i) => i.direct === 1);
  const unread = items.filter((i) => i.read_at == null).length;

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <AppHeader handle={config.displayHandle} me={getProfile()} current="inbox" unread={unread} activity={unreadActivityCounts().total} authed />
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
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold tracking-tight">Messages</h1>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="size-3" /> Direct messages — private by definition
              </p>
            </div>
            {unread > 0 && (
              <form action={markInboxReadAction}>
                <button
                  type="submit"
                  className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-primary transition-colors hover:bg-primary/10 dark:text-accent-foreground"
                >
                  <CheckCheck className="size-4" />
                  Mark all read
                </button>
              </form>
            )}
          </div>

          {items.length === 0 ? (
            <div className="surface flex flex-col items-center px-6 py-16 text-center">
              <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Mail className="size-5" />
              </span>
              <p className="text-sm font-medium">No messages yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Direct messages addressed to you will show up here.</p>
            </div>
          ) : (
            <section className="surface divide-y overflow-hidden" aria-label="Direct messages">
              {items.map((item) => (
                <InboxRow key={item.id} item={item} now={now} />
              ))}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

function InboxRow({ item, now }: { item: InboxItem; now: number }) {
  const isUnread = item.read_at == null;
  return (
    <article className={`relative flex gap-3 px-4 py-3.5 ${isUnread ? "bg-primary/[0.04]" : ""}`}>
      {isUnread && (
        <span aria-label="Unread" className="absolute top-1/2 left-1.5 size-1.5 -translate-y-1/2 rounded-full bg-primary" />
      )}
      <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={42} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[14px] leading-5">
          <span className={`truncate ${isUnread ? "font-bold" : "font-semibold"}`}>{item.actor_name ?? item.actor_handle}</span>
          {item.actor_handle && (
            <span className="hidden truncate text-[13px] text-muted-foreground select-all sm:inline">{item.actor_handle}</span>
          )}
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">
            {item.occurred_at ? relative(item.occurred_at, now) : ""}
          </span>
        </div>
        {item.summary && <p className="mt-0.5 text-sm font-medium">{item.summary}</p>}
        {item.content && (
          <p className={`mt-0.5 whitespace-pre-line break-words text-[15px] leading-[1.5] ${isUnread ? "text-foreground" : "text-foreground/80"}`}>
            {item.content}
          </p>
        )}
        {item.object_uri && (
          <a
            href={item.object_uri}
            className="mt-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            Open original <ExternalLink className="size-3" />
          </a>
        )}
      </div>
    </article>
  );
}
