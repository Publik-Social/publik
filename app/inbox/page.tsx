import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCheck, ExternalLink, Lock, Mail } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame } from "@/components/page-frame";
import { markInboxReadAction, retryDirectAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { ChatComposer } from "@/components/direct-reply";
import { MarkConversationRead } from "@/components/mark-conversation-read";
import { requestClock, relative } from "@/lib/relative";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { listConversations, type Conversation, type ConversationMessage } from "@/lib/direct";
import { unreadActivityCounts } from "@/lib/activity";
import { withoutLeadingMention } from "@/lib/text";

const hrefOf = (c: Conversation) => `/inbox?with=${encodeURIComponent(c.actorUri)}`;
const nameOf = (c: Conversation) => c.name ?? c.handle ?? "Someone";

/**
 * Messages: direct messages, one conversation per person (2026-12-19).
 *
 * Review 2026-12-20: a chat, not a column of posts. People on the left,
 * the open conversation on the right as speech bubbles (theirs left, hers
 * right) with the composer always under it. On a phone the list and the
 * conversation are two screens (?with=<their address>).
 */
export default async function InboxPage({ searchParams }: { searchParams: Promise<{ with?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { with: withParam } = await searchParams;
  const now = requestClock();
  const conversations = listConversations();
  const unread = conversations.reduce((n, c) => n + c.unread, 0);
  // on a wide screen the newest conversation is open when none is chosen
  const chosen = conversations.find((c) => c.actorUri === withParam) ?? null;
  const open = chosen ?? conversations[0] ?? null;

  return (
    <main className="min-h-screen pb-10">
      <AppHeader handle={config.displayHandle} me={getProfile()} current="inbox" unread={unread} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "Messages", detail: chosen ? (chosen.name ?? chosen.handle ?? undefined) : undefined }} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead
          title="Messages"
          aside={
            unread > 0 ? (
              <span className="flex items-center gap-3">
                {unread} new
                <form action={markInboxReadAction}>
                  <button
                    type="submit"
                    className="-my-2 flex h-8 items-center gap-1.5 rounded-lg px-2 font-sans text-[13px] font-medium tracking-normal text-highlight normal-case transition-colors hover:bg-tile"
                  >
                    <CheckCheck className="size-4" />
                    Mark all read
                  </button>
                </form>
              </span>
            ) : undefined
          }
        />

        {conversations.length === 0 ? (
          <div className="mx-auto mt-8 flex max-w-(--measure) flex-col items-center rounded-(--r-panel) bg-card px-6 py-16 text-center ring-1 ring-border">
            <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Mail className="size-5" />
            </span>
            <p className="text-sm font-medium">No messages yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When someone writes to you privately, the conversation shows up here.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:mt-7 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)]">
            <nav aria-label="Conversations" className={`flex min-w-0 flex-col gap-1 ${chosen ? "max-md:hidden" : ""}`}>
              {conversations.map((c) => (
                <ConversationLink key={c.actorUri} c={c} now={now} active={open?.actorUri === c.actorUri} />
              ))}
              <p className="mt-3 flex items-center gap-1.5 px-3 text-[13px] text-muted-foreground">
                <Lock className="size-3" /> Only you and the other person see these.
              </p>
            </nav>
            {open && (
              <div className={`min-w-0 ${chosen ? "" : "max-md:hidden"}`}>
                <ConversationView key={open.actorUri} c={open} now={now} />
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function preview(c: Conversation): string {
  const last = c.messages[c.messages.length - 1];
  const text = last.body ? withoutLeadingMention(last.body, config.handle) : last.from === "them" && last.summary ? last.summary : "";
  return (last.from === "me" ? "You: " : "") + text.replace(/\s+/g, " ");
}

function ConversationLink({ c, now, active }: { c: Conversation; now: number; active: boolean }) {
  return (
    <Link
      href={hrefOf(c)}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors ${active ? "md:bg-tile" : "hover:bg-muted/60"}`}
    >
      <ActorAvatar src={c.avatar} name={c.name} handle={c.handle} size={40} />
      <span className="min-w-0 flex-1 leading-5">
        <span className="flex items-baseline gap-2">
          <span className={`truncate text-[14.5px] ${c.unread > 0 ? "font-semibold" : "font-medium"}`}>{nameOf(c)}</span>
          <span className="ml-auto shrink-0 text-[12.5px] text-muted-foreground">{relative(c.lastAt, now)}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className={`truncate text-[13.5px] ${c.unread > 0 ? "text-foreground" : "text-muted-foreground"}`}>{preview(c)}</span>
          {c.unread > 0 && (
            <span className="ml-auto flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-highlight px-1 text-[11px] font-semibold text-highlight-foreground tabular-nums">
              {c.unread}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

/** Messages a few minutes apart from the same side form one run: one time stamp, tighter gaps. */
function runsOf(messages: ConversationMessage[]): ConversationMessage[][] {
  const runs: ConversationMessage[][] = [];
  for (const m of messages) {
    const run = runs[runs.length - 1];
    const prev = run?.[run.length - 1];
    if (prev && prev.from === m.from && new Date(m.at).getTime() - new Date(prev.at).getTime() < 10 * 60_000) run.push(m);
    else runs.push([m]);
  }
  return runs;
}

function ConversationView({ c, now }: { c: Conversation; now: number }) {
  const name = nameOf(c);
  const last = [...c.messages].reverse().find((m) => m.from === "them");
  const firstName = name.split(/\s+/)[0];

  return (
    <section
      aria-label={`Conversation with ${name}`}
      className="flex flex-col overflow-hidden rounded-(--r-panel) bg-card ring-1 ring-border md:sticky md:top-20 md:h-[calc(100dvh-7rem)] md:min-h-[420px]"
    >
      <MarkConversationRead actorUri={c.actorUri} when={c.unread > 0} />
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Link href="/inbox" aria-label="All conversations" className="-ml-1 flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted md:hidden">
          <ArrowLeft className="size-4" />
        </Link>
        <ActorAvatar src={c.avatar} name={c.name} handle={c.handle} size={36} />
        <div className="min-w-0 flex-1 leading-5">
          <p className="truncate text-[15px] font-semibold">{name}</p>
          {c.handle && <p className="truncate text-[13px] text-muted-foreground select-all">{c.handle}</p>}
        </div>
      </header>

      {/* column-reverse keeps the newest message in view without script */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
        <ol className="flex flex-col gap-4 px-4 py-5">
          {runsOf(c.messages).map((run) => (
            <Run key={`${run[0].from}:${run[0].id}`} run={run} now={now} />
          ))}
        </ol>
      </div>

      {last && (
        <div className="border-t bg-background/60 px-3 pb-3">
          <ChatComposer itemId={last.id} objectUri={last.objectUri ?? c.actorUri} handle={c.handle} firstName={firstName} />
        </div>
      )}
    </section>
  );
}

function Run({ run, now }: { run: ConversationMessage[]; now: number }) {
  const mine = run[0].from === "me";
  const end = run[run.length - 1];
  return (
    <li className={`flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
      {run.map((m, i) => (
        <Bubble key={m.id} m={m} first={i === 0} last={i === run.length - 1} />
      ))}
      <p className="flex items-center gap-1.5 px-1 text-[12.5px] text-muted-foreground">
        {relative(end.at, now)}
        {end.from === "them" && end.objectUri && /^https?:\/\//.test(end.objectUri) && (
          <a href={end.objectUri} target="_blank" rel="noopener noreferrer" aria-label="Open original" className="rounded p-0.5 hover:text-foreground">
            <ExternalLink className="size-3" />
          </a>
        )}
      </p>
    </li>
  );
}

function Bubble({ m, first, last }: { m: ConversationMessage; first: boolean; last: boolean }) {
  const mine = m.from === "me";
  const body = m.body ? (mine ? m.body : withoutLeadingMention(m.body, config.handle)) : "";
  // the corner nearest the speaker tightens on the last bubble of a run
  const shape = mine
    ? `rounded-[20px] ${last ? "rounded-br-md" : ""} ${first ? "" : "rounded-tr-md"}`
    : `rounded-[20px] ${last ? "rounded-bl-md" : ""} ${first ? "" : "rounded-tl-md"}`;
  return (
    <div className={`flex max-w-[85%] flex-col ${mine ? "items-end" : "items-start"} sm:max-w-[75%]`}>
      <div className={`${shape} px-4 py-2.5 ${mine ? "bg-tile" : "bg-muted"} ${m.from === "them" && m.unread ? "ring-2 ring-highlight/30" : ""}`}>
        {m.from === "them" && m.summary && <p className="mb-1 text-[13px] font-medium text-muted-foreground">{m.summary}</p>}
        {body && <p className="font-serif text-[17px] leading-[1.45] whitespace-pre-line break-words">{body}</p>}
      </div>
      {mine && m.state === "failed" && (
        <form action={retryDirectAction} className="mt-1 flex items-center gap-2 px-1 text-[13px] text-destructive">
          <input type="hidden" name="id" value={m.id} />
          Not delivered.
          <button type="submit" className="font-medium underline underline-offset-2 hover:text-foreground">
            Retry
          </button>
        </form>
      )}
      {mine && m.state === "pending" && <p className="mt-1 px-1 text-[12.5px] text-muted-foreground">Sending…</p>}
    </div>
  );
}
