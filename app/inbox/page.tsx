import { CheckCheck, ExternalLink, Lock, Mail } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import { markInboxReadAction, retryDirectAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { requestClock, relative } from "@/lib/relative";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { listConversations, type Conversation } from "@/lib/direct";
import { DirectReply } from "@/components/direct-reply";
import { unreadActivityCounts } from "@/lib/activity";

export default async function InboxPage() {
  if (!(await isAuthed())) redirect("/login");
  const now = requestClock();
  // The inbox is for what is addressed to you — direct messages (2026-12-19),
  // one conversation per person with her answers in it.
  const conversations = listConversations();
  const unread = conversations.reduce((n, c) => n + c.unread, 0);

  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={getProfile()} current="inbox" unread={unread} activity={unreadActivityCounts().total} authed back="/" />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Messages" aside={unread > 0 ? `${unread} new` : undefined} />
        <div className={`${measure} flex flex-col gap-6 pt-5 sm:pt-7`}>
          <div className="-mb-2 flex min-h-8 items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[13.5px] text-muted-foreground">
                <Lock className="size-3" /> Direct messages — private by definition
              </p>
            </div>
            {unread > 0 && (
              <form action={markInboxReadAction}>
                <button
                  type="submit"
                  className="-mr-3 flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13.5px] font-medium text-highlight transition-colors hover:bg-tile"
                >
                  <CheckCheck className="size-4" />
                  Mark all read
                </button>
              </form>
            )}
          </div>

          {conversations.length === 0 ? (
            <div className="flex flex-col items-center border-y px-6 py-16 text-center">
              <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Mail className="size-5" />
              </span>
              <p className="text-sm font-medium">No messages yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Direct messages addressed to you will show up here.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-6 border-b">
              {conversations.map((c) => (
                <ConversationCard key={c.actorUri} conversation={c} now={now} />
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function ConversationCard({ conversation: c, now }: { conversation: Conversation; now: number }) {
  const name = c.name ?? c.handle ?? "Someone";
  const last = [...c.messages].reverse().find((m) => m.from === "them");
  return (
    <section aria-label={`Conversation with ${name}`} className="border-t">
      <header className="flex items-center gap-3 border-b py-3">
        <ActorAvatar src={c.avatar} name={c.name} handle={c.handle} size={36} />
        <div className="min-w-0 flex-1 leading-5">
          <p className="truncate text-[15px] font-semibold">{name}</p>
          {c.handle && <p className="truncate text-[13.5px] text-muted-foreground select-all">{c.handle}</p>}
        </div>
        {c.unread > 0 && (
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-highlight">
            <span aria-hidden className="size-1.5 rounded-full bg-highlight" />
            {c.unread} new
          </span>
        )}
      </header>
      <ol className="flex flex-col gap-3.5 py-3.5">
        {c.messages.map((m) => (
          <li key={`${m.from}:${m.id}`} className={m.from === "me" ? "border-l-2 border-highlight/40 pl-3" : ""}>
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <span className={m.from === "me" ? "font-medium text-highlight" : "font-medium text-foreground"}>
                {m.from === "me" ? "You" : name}
              </span>
              <span aria-hidden>·</span>
              <span>{relative(m.at, now)}</span>
              {m.from === "them" && m.unread && <span aria-label="Unread" className="size-1.5 rounded-full bg-highlight" />}
            </p>
            {m.from === "them" && m.summary && <p className="mt-0.5 text-sm font-medium">{m.summary}</p>}
            {m.body && (
              <p className="mt-0.5 text-[15px] leading-[1.5] whitespace-pre-line break-words">{m.body}</p>
            )}
            {m.from === "me" && m.state === "failed" && (
              <form action={retryDirectAction} className="mt-1 flex items-center gap-2 text-[13px] text-destructive">
                <input type="hidden" name="id" value={m.id} />
                Not delivered.
                <button type="submit" className="font-medium underline underline-offset-2 hover:text-foreground">
                  Retry
                </button>
              </form>
            )}
            {m.from === "them" && m.objectUri && (
              <a href={m.objectUri} className="mt-1 inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
                Open original <ExternalLink className="size-3" />
              </a>
            )}
          </li>
        ))}
      </ol>
      {last && (
        <div className="border-t py-2">
          <DirectReply itemId={last.id} objectUri={last.objectUri ?? c.actorUri} handle={c.handle} />
        </div>
      )}
    </section>
  );
}
