import { ActorAvatar } from "@/components/actor-avatar";
import { SensitiveFold } from "@/components/sensitive-fold";
import { LikeMark, ReplyMark, RepostMark } from "@/components/icons";
import { ShareButton } from "@/components/share-button";
import type { ArticleReply } from "@/lib/article-page";
import type { Reactions } from "@/lib/reactions";
import { relative } from "@/lib/relative";
import { NOTE_CLASS } from "@/lib/short-note";

/**
 * The foot of a reading page, shared by essays (/a/…) and notes
 * (/posts/…), so both read as her publication: the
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
    // text actions, not pills: bordered buttons are UI-kit language, a quiet line under a rule is editorial
    <div className="flex items-center gap-5 border-t border-foreground py-3.5 sm:gap-6">
      {reacts.map(({ label, n, Icon }) => (
        <a
          key={label}
          href={href}
          data-react={label}
          className="flex items-center gap-1.5 text-[14px] font-medium text-ink-2 tabular-nums transition-colors hover:text-foreground"
        >
          <Icon className="size-[17px]" />
          {label}
          {n > 0 && <span className="text-muted-foreground">{n}</span>}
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
        <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">Oldest first</span>
      </div>
      <ol>
        {replies.map((r) => (
          <li key={r.uri} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 border-b py-[18px]">
            <ActorAvatar src={r.avatar} name={r.name} handle={r.handle ?? r.name} size={32} />
            <div className="min-w-0">
              {/* the name, never the domain (Mastodon's tell): that lives in the tooltip */}
              <p className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[15px] font-medium" title={r.handle ?? undefined}>
                  {r.name}
                </span>
                <a
                  href={r.uri}
                  rel="nofollow noopener noreferrer"
                  className="shrink-0 font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase tabular-nums hover:text-foreground"
                >
                  {relative(r.at, now)}
                </a>
              </p>
              {r.warning ? (
                <SensitiveFold warning={r.warning}>
                  <p className={`mt-[3px] break-words whitespace-pre-line text-pretty ${NOTE_CLASS}`}>{r.text}</p>
                </SensitiveFold>
              ) : (
                <p className={`mt-[3px] break-words whitespace-pre-line text-pretty ${NOTE_CLASS}`}>{r.text}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
