import Link from "next/link";
import { ActorAvatar } from "@/components/actor-avatar";
import { MomentButton } from "@/components/listen-button";
import { ReplyTools } from "@/components/reply-tools";
import { SensitiveFold } from "@/components/sensitive-fold";
import type { Track } from "@/lib/player";
import { relative } from "@/lib/relative";
import type { EpisodeReply } from "@/lib/podcast";

/**
 * Replies to an episode, like notes in its margin: the ones about a moment
 * first, in the order of the episode, each with a button that plays it.
 */
export function EpisodeReplies({ replies, trackOf, now, tools = false }: { replies: EpisodeReply[]; trackOf: (reply: EpisodeReply) => Track | null; now: number; /** she made it: answer, or keep for later */ tools?: boolean }) {
  return (
    <ol>
      {replies.map((r) => {
        const track = trackOf(r);
        const said = (
          <p className="mt-0.5 font-serif text-[17.5px] leading-[1.42] break-words whitespace-pre-line text-pretty">
            {r.at != null && track && <MomentButton track={track} at={r.at} />}
            {r.text}
          </p>
        );
        return (
          <li key={r.uri} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 border-t py-4 first:border-t-0">
            <ActorAvatar src={r.avatar} name={r.name} handle={r.handle ?? r.name} size={32} />
            <div className="min-w-0">
              <p className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[15px] font-medium" title={r.handle ?? undefined}>
                  {r.name}
                </span>
                <span className="flex shrink-0 items-baseline gap-2 font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase tabular-nums">
                  {r.about && (
                    <Link href={r.about.href} className="hover:text-foreground">
                      {r.about.label}
                    </Link>
                  )}
                  <a href={r.uri} rel="nofollow noopener noreferrer" className="hover:text-foreground">
                    {relative(r.when, now)}
                  </a>
                </span>
              </p>
              {r.about?.question && <p className="mt-1 line-clamp-2 font-serif text-[15.5px] text-muted-foreground italic">{r.about.question}</p>}
              {r.warning ? <SensitiveFold warning={r.warning}>{said}</SensitiveFold> : said}
              {r.answered && (
                <p className="mt-1.5 text-[13.5px] text-muted-foreground">
                  <Link href={`/podcast/${r.answered.number}${r.answered.at ? `?t=${r.answered.at}` : ""}`} className="font-medium text-highlight hover:underline">
                    Answered in episode {r.answered.number}
                  </Link>
                </p>
              )}
              {tools && !r.answered && <ReplyTools uri={r.uri} handle={r.handle} kept={r.kept} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
