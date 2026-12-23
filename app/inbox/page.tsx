import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCheck, ChevronRight, ExternalLink, Lock, Mail, PenLine } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame } from "@/components/page-frame";
import { markInboxReadAction, retryDirectAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { RequestActions } from "@/components/request-actions";
import { ChatComposer } from "@/components/direct-reply";
import { DeleteConversation, DeletableMessage } from "@/components/direct-delete";
import { MessageMedia } from "@/components/message-media";
import { SensitiveFold } from "@/components/sensitive-fold";
import { NewMessage, type MessagePerson } from "@/components/new-message";
import { buttonVariants } from "@/components/ui/button";
import { MarkConversationRead } from "@/components/mark-conversation-read";
import { requestClock, relative } from "@/lib/relative";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { listConversations, listDirectRequests, type Conversation, type ConversationMessage } from "@/lib/direct";
import { unreadActivityCounts } from "@/lib/activity";
import { NO_DIRECT_TEXT, noDirectReason } from "@/lib/direct-reach";
import { listFollowers } from "@/lib/followers";
import { hiddenActors } from "@/lib/muted";
import { profileHref } from "@/lib/people-href";
import { getRemoteProfile, type RemoteProfile } from "@/lib/remote-profile";
import { listFollowing } from "@/lib/social";
import { withoutLeadingMention } from "@/lib/text";

const hrefOf = (c: Conversation, request = false) => `/inbox?${request ? "requests=1&" : ""}with=${encodeURIComponent(c.actorUri)}`;
const nameOf = (c: Conversation) => c.name ?? c.handle ?? "Someone";

/**
 * Messages: direct messages, one conversation per person (2026-12-19).
 *
 * Review 2026-12-20: a chat, not a column of posts. People on the left,
 * the open conversation on the right as speech bubbles (theirs left, hers
 * right) with the composer always under it. On a phone the list and the
 * conversation are two screens (?with=<their address>).
 *
 * Starting one (2026-12-22): ?new=1 asks who it's to, ?to=<address> looks
 * them up and shows who they are above an empty conversation.
 *
 * Requests (2026-12-22): messages from people she doesn't follow and hasn't
 * written to wait in their own list (?requests=1), without a badge, until
 * she accepts, answers, deletes or blocks. Nothing is loaded from their
 * server before that: no picture, no link to the original.
 */
export default async function InboxPage({ searchParams }: { searchParams: Promise<{ with?: string; to?: string; new?: string; requests?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { with: withParam, to, new: isNew, requests: wantsRequests } = await searchParams;
  const now = requestClock();
  const known = listConversations();
  const requests = listDirectRequests();
  // a request opened by its person's address shows as one, wherever the link came from
  const inRequests = requests.length > 0 && (Boolean(wantsRequests) || requests.some((c) => c.actorUri === withParam));
  const conversations = inRequests ? requests : known;
  const unread = known.reduce((n, c) => n + c.unread, 0);
  // on a wide screen the newest conversation is open when none is chosen
  const chosen = conversations.find((c) => c.actorUri === withParam) ?? null;
  const start = !chosen && (to || isNew) ? await startOf(typeof to === "string" ? to.trim() : "") : null;
  if (start?.step === "write" && [...known, ...requests].some((c) => c.actorUri === start.person.actorUri)) {
    redirect(`/inbox?with=${encodeURIComponent(start.person.actorUri)}`);
  }
  const open = start ? null : (chosen ?? conversations[0] ?? null);
  const pane = Boolean(chosen || start);

  return (
    <main className="min-h-screen pb-10">
      <AppHeader handle={config.displayHandle} me={getProfile()} current="inbox" unread={unread} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "Messages", detail: chosen ? (chosen.name ?? chosen.handle ?? undefined) : undefined }} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead
          title="Messages"
          aside={
            <span className="flex items-center gap-3">
              {unread > 0 && (
                <>
                  {unread} new
                  <form action={markInboxReadAction}>
                    <button
                      type="submit"
                      className="-my-2 flex h-8 items-center gap-1.5 rounded-lg px-2 font-sans text-[13px] font-medium tracking-normal text-highlight normal-case transition-colors hover:bg-tile"
                    >
                      <CheckCheck className="size-4" />
                      <span className="max-sm:sr-only">Mark all read</span>
                    </button>
                  </form>
                </>
              )}
              {!start && (
                <Link href="/inbox?new=1" className={buttonVariants({ size: "sm", className: "-my-2 font-sans tracking-normal normal-case" })}>
                  <PenLine /> New message
                </Link>
              )}
            </span>
          }
        />

        {known.length + requests.length === 0 && start ? (
          <div className="mx-auto mt-5 max-w-(--measure) sm:mt-7">
            <StartPane start={start} />
          </div>
        ) : known.length + requests.length === 0 ? (
          <div className="mx-auto mt-8 flex max-w-(--measure) flex-col items-center rounded-(--r-panel) bg-card px-6 py-16 text-center ring-1 ring-border">
            <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Mail className="size-5" />
            </span>
            <p className="text-sm font-medium">No messages yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Private conversations show up here. Start one with New message.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:mt-7 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)]">
            <nav aria-label="Conversations" className={`flex min-w-0 flex-col gap-1 ${pane ? "max-md:hidden" : ""}`}>
              {inRequests ? (
                <Link href="/inbox" className="mb-1 flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[14.5px] font-medium hover:bg-muted/60">
                  <ArrowLeft className="size-4 text-muted-foreground" /> Requests
                </Link>
              ) : (
                requests.length > 0 && (
                  <Link href="/inbox?requests=1" className="mb-1 flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[14.5px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground">
                    Requests <span className="tabular-nums">{requests.length}</span>
                    <ChevronRight className="ml-auto size-4" />
                  </Link>
                )
              )}
              {conversations.map((c) => (
                <ConversationLink key={c.actorUri} c={c} now={now} active={open?.actorUri === c.actorUri} request={inRequests} />
              ))}
              <p className="mt-3 flex items-center gap-1.5 px-3 text-[13px] text-muted-foreground">
                {inRequests ? (
                  "From people you don’t follow and haven’t written to. They can’t see that you’ve read these."
                ) : (
                  <>
                    <Lock className="size-3" /> Only you and the other person see these.
                  </>
                )}
              </p>
            </nav>
            {start && (
              <div className="min-w-0">
                <StartPane start={start} />
              </div>
            )}
            {open && (
              <div className={`min-w-0 ${chosen ? "" : "max-md:hidden"}`}>
                <ConversationView key={open.actorUri} c={open} now={now} request={inRequests} />
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

type Start =
  | { step: "choose"; people: MessagePerson[]; typed: string; problem: string | null }
  | { step: "write"; person: RemoteProfile };

/** Where a new message stands: choosing who it's to, or writing to the person found. */
async function startOf(to: string): Promise<Start> {
  const choose = (problem: string | null): Start => ({ step: "choose", people: messagePeople(), typed: /^https?:/.test(to) ? "" : to, problem });
  if (!to) return choose(null);
  // said before looking them up: Threads and the bridge would only answer with a puzzle
  const typedHost = /^@?[^@\s]+@([^@\s/]+)$/.exec(to)?.[1];
  const unreachable = noDirectReason(typedHost ? `https://${typedHost}` : to);
  if (unreachable) return choose(NO_DIRECT_TEXT[unreachable]);
  const result = await getRemoteProfile(to);
  if (!result.ok) {
    return choose(
      result.error === "invalid"
        ? "Pick someone from the list, or type their whole address, like @name@mastodon.social."
        : result.error === "unreachable"
          ? "Their server didn’t answer. Try again in a moment."
          : `Couldn’t find anyone at ${to}.`,
    );
  }
  const p = result.profile;
  const cannot = noDirectReason(p.actorUri);
  if (cannot) return choose(NO_DIRECT_TEXT[cannot]);
  if (p.actorUri === `${config.origin}/users/${config.handle}`) return choose("That’s you.");
  if (hiddenActors().has(p.actorUri)) return choose(`You’ve muted or blocked ${p.name}. Undo that in Settings to write to them.`);
  return { step: "write", person: p };
}

/** People she follows, then her readers: whoever a message can reach. */
function messagePeople(): MessagePerson[] {
  const hidden = hiddenActors();
  const people = new Map<string, MessagePerson>();
  for (const p of [...listFollowing(), ...listFollowers()]) {
    if (people.has(p.actor_uri) || hidden.has(p.actor_uri) || noDirectReason(p.actor_uri)) continue;
    people.set(p.actor_uri, { uri: p.actor_uri, name: p.name, handle: p.handle, avatar: p.avatar ?? null });
  }
  return [...people.values()].slice(0, 1000);
}

function StartPane({ start }: { start: Start }) {
  const back = (href: string, label: string, className = "") => (
    <Link href={href} aria-label={label} className={`-ml-1 flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted ${className}`}>
      <ArrowLeft className="size-4" />
    </Link>
  );
  if (start.step === "choose") {
    return (
      <section aria-label="New message" className="rounded-(--r-panel) bg-card ring-1 ring-border">
        <header className="flex items-center gap-3 border-b px-4 py-3">
          {back("/inbox", "All conversations")}
          <h2 className="text-[15px] font-semibold">New message</h2>
        </header>
        <div className="flex flex-col gap-3 p-4">
          {start.problem && <p role="alert" className="text-[14px] font-medium text-destructive">{start.problem}</p>}
          <NewMessage key={start.typed} people={start.people} defaultValue={start.typed} />
        </div>
      </section>
    );
  }
  const p = start.person;
  const firstName = p.name.split(/\s+/)[0] || p.name;
  return (
    <section aria-label={`New message to ${p.name}`} className="flex flex-col overflow-hidden rounded-(--r-panel) bg-card ring-1 ring-border">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        {back("/inbox?new=1", "Choose someone else")}
        <h2 className="text-[15px] font-semibold">New message</h2>
      </header>
      <div className="flex flex-col items-center px-6 py-10 text-center">
        <ActorAvatar src={p.avatar} name={p.name} handle={p.handle} size={72} />
        <p className="mt-4 font-display text-[28px] leading-none tracking-[-0.022em] break-words">{p.name}</p>
        <p className="mt-2 text-[14px] break-all text-muted-foreground select-all">{p.handle}</p>
        {p.bio && <p className="mt-3 line-clamp-3 max-w-[44ch] font-serif text-[16px] leading-[1.45] text-ink-2">{p.bio}</p>}
        <Link href={profileHref(p.handle, p.actorUri) ?? "/inbox"} className="mt-3 text-[13.5px] font-medium text-highlight underline-offset-2 hover:underline">
          See their profile
        </Link>
      </div>
      <div className="border-t bg-background/60 px-3 pb-3">
        <ChatComposer actorUri={p.actorUri} handle={p.handle} firstName={firstName} start />
        <p className="mt-2.5 flex items-start gap-1.5 px-1 text-[13px] leading-[1.4] text-muted-foreground">
          <Lock className="mt-[3px] size-3 shrink-0" />
          Only you and {firstName} see this. It isn’t encrypted, so use Signal for anything truly secret.
        </p>
      </div>
    </section>
  );
}

/** "Photo", "3 photos", "Video": what a message without words shows in the list. */
function mediaLabel(media: ConversationMessage["media"]): string {
  if (media.length === 0) return "";
  const types = new Set(media.map((m) => ("type" in m ? m.type : "image")));
  const word = types.size > 1 ? "attachment" : types.has("video") ? "video" : types.has("audio") ? "sound" : "photo";
  return media.length > 1 ? `${media.length} ${word}s` : word[0].toUpperCase() + word.slice(1);
}

function preview(c: Conversation): string {
  const last = c.messages[c.messages.length - 1];
  const text = withoutLeadingMention(last.body ?? "", config.handle) || (last.from === "them" && last.summary) || mediaLabel(last.media);
  return (last.from === "me" ? "You: " : "") + text.replace(/\s+/g, " ");
}

function ConversationLink({ c, now, active, request }: { c: Conversation; now: number; active: boolean; request: boolean }) {
  return (
    <Link
      href={hrefOf(c, request)}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors ${active ? "md:bg-tile" : "hover:bg-muted/60"}`}
    >
      <ActorAvatar src={request ? null : c.avatar} name={c.name} handle={c.handle} size={40} />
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

function ConversationView({ c, now, request }: { c: Conversation; now: number; request: boolean }) {
  const name = nameOf(c);
  const last = [...c.messages].reverse().find((m) => m.from === "them");
  const firstName = name.split(/\s+/)[0];

  return (
    <section
      aria-label={`Conversation with ${name}`}
      className="flex flex-col overflow-hidden rounded-(--r-panel) bg-card ring-1 ring-border md:sticky md:top-20 md:h-[calc(100dvh-7rem)] md:min-h-[420px]"
    >
      <MarkConversationRead actorUri={c.actorUri} when={c.unread > 0} />
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <Link href={request ? "/inbox?requests=1" : "/inbox"} aria-label={request ? "All requests" : "All conversations"} className="-ml-1 flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted md:hidden">
          <ArrowLeft className="size-4" />
        </Link>
        <ActorAvatar src={request ? null : c.avatar} name={c.name} handle={c.handle} size={36} />
        <div className="min-w-0 flex-1 leading-5">
          <p className="truncate text-[15px] font-semibold">{name}</p>
          {c.handle && <p className="truncate text-[13px] text-muted-foreground select-all">{c.handle}</p>}
        </div>
        {!request && <DeleteConversation actorUri={c.actorUri} firstName={firstName} hasMine={c.messages.some((m) => m.from === "me")} />}
      </header>

      {/* column-reverse keeps the newest message in view without script */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
        <ol className="flex flex-col gap-4 px-4 py-5">
          {runsOf(c.messages).map((run) => (
            <Run key={`${run[0].from}:${run[0].id}`} run={run} now={now} request={request} name={name} />
          ))}
        </ol>
      </div>

      <div className="border-t bg-background/60 px-3 pb-3">
        {request && <RequestActions actorUri={c.actorUri} name={c.name} handle={c.handle} firstName={firstName} />}
        {last?.from === "them" && last.others.length > 0 && (
          <p className="px-1 pt-2.5 text-[13px] text-muted-foreground">Only {firstName} gets your answer, not the others.</p>
        )}
        <ChatComposer actorUri={c.actorUri} handle={c.handle} firstName={firstName} start={request} autoFocus={false} />
      </div>
    </section>
  );
}

function Run({ run, now, request, name }: { run: ConversationMessage[]; now: number; request: boolean; name: string }) {
  const mine = run[0].from === "me";
  const end = run[run.length - 1];
  return (
    <li className={`flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
      {run.map((m, i) => (
        <Bubble key={m.id} m={m} first={i === 0} last={i === run.length - 1} request={request} name={name} />
      ))}
      <p className="flex items-center gap-1.5 px-1 text-[12.5px] text-muted-foreground">
        {end.from === "them" && end.others.length > 0 && <span className="break-all">Also to {end.others.join(", ")} ·</span>}
        {relative(end.at, now)}
        {!request && end.from === "them" && end.objectUri && /^https?:\/\//.test(end.objectUri) && (
          <a href={end.objectUri} target="_blank" rel="noopener noreferrer" aria-label="Open original" className="rounded p-0.5 hover:text-foreground">
            <ExternalLink className="size-3" />
          </a>
        )}
      </p>
    </li>
  );
}

function Bubble({ m, first, last, request, name }: { m: ConversationMessage; first: boolean; last: boolean; request: boolean; name: string }) {
  const mine = m.from === "me";
  const body = m.body ? (mine ? m.body : withoutLeadingMention(m.body, config.handle)) : "";
  // the corner nearest the speaker tightens on the last bubble of a run
  const shape = mine
    ? `rounded-[20px] ${last ? "rounded-br-md" : ""} ${first ? "" : "rounded-tr-md"}`
    : `rounded-[20px] ${last ? "rounded-bl-md" : ""} ${first ? "" : "rounded-tl-md"}`;
  const summary = m.from === "them" ? m.summary : null;
  // a stranger's pictures aren't loaded: that would show them she has looked
  const waiting = request && m.media.length > 0 ? `${mediaLabel(m.media)}. Accept to see ${m.media.length > 1 ? "them" : "it"}.` : null;
  const media = !waiting && m.media.length > 0 && (
    <MessageMedia
      items={
        m.from === "me"
          ? m.media.map((p) => ({ url: p.path, type: "image" as const, alt: p.alt_text, width: p.width, height: p.height }))
          : m.media.map((x) => ({ url: x.url, type: x.type, alt: x.alt }))
      }
      author={mine ? "You" : name}
      caption={body || null}
    />
  );
  const content = (
    <div className={`flex min-w-0 flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
      {m.from === "them" && m.warning && media ? <SensitiveFold warning={m.warning}>{media}</SensitiveFold> : media}
      {(body || summary || waiting) && (
        <div className={`${shape} px-4 py-2.5 ${mine ? "bg-tile" : "bg-muted"} ${m.from === "them" && m.unread ? "ring-2 ring-highlight/30" : ""}`}>
          {summary && <p className="mb-1 text-[13px] font-medium text-muted-foreground">{summary}</p>}
          {body && <p className="font-serif text-[17px] leading-[1.45] whitespace-pre-line break-words">{body}</p>}
          {waiting && <p className="text-[13.5px] text-muted-foreground">{waiting}</p>}
        </div>
      )}
    </div>
  );
  return (
    <div className={`flex max-w-[85%] flex-col ${mine ? "items-end" : "items-start"} sm:max-w-[75%]`}>
      {request ? (
        content
      ) : (
        <DeletableMessage id={m.id} from={m.from} firstName={name.split(/\s+/)[0]} delivered={m.from === "them" || m.state !== "failed"}>
          {content}
        </DeletableMessage>
      )}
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
