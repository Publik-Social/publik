import { ActorAvatar } from "@/components/actor-avatar";
import { domainOf } from "@/components/app-header";
import { LikeMark, ReplyMark, RepostMark } from "@/components/icons";
import { ShareButton } from "@/components/share-button";
import type { ArticleReply } from "@/lib/article-page";
import type { Reactions } from "@/lib/reactions";
import { relative } from "@/lib/relative";
import { NOTE_CLASS } from "@/lib/short-note";

/**
 * The foot of a reading page, shared by essays (/a/…) and notes
 * (/posts/…) since 2026-12-20, so both read as her publication: the
 * reaction bar between an ink and a hair rule, and the replies.
 */

/** Like · Repost · Reply, with Share at the right. Visitors react from their own app (the follow box); she sees who did in Activity. */
export function ReactionBar({
  counts,
  replies,
  href,
  url,
  title,
}: {
  counts: Reactions;
  /** replies that reached this server, when it knows more than the count */
  replies: number;
  href: string;
  url: string;
  title: string;
}) {
  const reacts = [
    { label: "Like", n: counts.likes, Icon: LikeMark },
    { label: "Repost", n: counts.boosts, Icon: RepostMark },
    { label: "Reply", n: Math.max(counts.replies, replies), Icon: ReplyMark },
  ];
  return (
    <div className="flex items-center gap-1.5 border-t border-b border-t-foreground py-3.5 sm:gap-2.5">
      {reacts.map(({ label, n, Icon }) => (
        <a
          key={label}
          href={href}
          className="flex h-[38px] items-center gap-2 rounded-lg border bg-card px-2.5 text-[14px] text-ink-2 tabular-nums transition-colors hover:border-foreground hover:text-foreground sm:px-3.5"
        >
          <Icon className="size-[18px]" />
          {n > 0 ? `${label} · ${n}` : label}
        </a>
      ))}
      <ShareButton url={url} title={title} className="ml-auto max-sm:hidden" />
    </div>
  );
}

/** "N replies" over an ink rule, then each reply, oldest first. */
export function ReplyList({ replies, now, className = "" }: { replies: ArticleReply[]; now: number; className?: string }) {
  if (replies.length === 0) return null;
  return (
    <section aria-label="Replies" className={className}>
      <div className="flex items-baseline justify-between border-b border-foreground pb-3">
        <h2 className="font-serif text-[28px] leading-none tracking-[-0.02em]">
          {replies.length === 1 ? "1 reply" : `${replies.length} replies`}
        </h2>
        <span className="text-[13.5px] text-muted-foreground">Oldest first</span>
      </div>
      <ol>
        {replies.map((r) => (
          <li key={r.uri} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 border-b py-[18px]">
            <ActorAvatar src={r.avatar} name={r.name} handle={r.handle ?? r.name} size={32} />
            <div className="min-w-0">
              <p className="truncate text-[14px]">
                <b className="font-semibold">{r.name}</b>
                <span className="text-muted-foreground">
                  {r.handle && <> · {domainOf(r.handle)}</>} ·{" "}
                  <a href={r.uri} rel="nofollow noopener noreferrer" className="hover:underline">
                    {relative(r.at, now)}
                  </a>
                </span>
              </p>
              <p className={`mt-[3px] break-words whitespace-pre-line text-pretty ${NOTE_CLASS}`}>{r.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
