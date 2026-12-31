import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { AppHeader } from "@/components/app-header";
import { EpisodePage, EpisodeSection } from "@/components/episode-page";
import { EpisodeReplies } from "@/components/episode-replies";
import { PlayFrom } from "@/components/listen-button";
import { ReplyAtButton } from "@/components/reply-at";
import { buttonVariants } from "@/components/ui/button";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { remoteEpisode } from "@/lib/episode-remote";
import { profileHref } from "@/lib/people-href";
import { getListening } from "@/lib/podcast-listening";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";
import { unreadCount } from "@/lib/social";
import { formatTime } from "@/lib/time-code";

export const metadata = { title: "Listen" };

/** Someone else's episode, opened from her feed: the same page, with Reply at the moment she is at. */
export default async function ListenPage({ searchParams }: { searchParams: Promise<{ uri?: string; t?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { uri, t } = await searchParams;
  if (!uri || !/^https?:\/\//.test(uri)) notFound();
  const found = getListening(uri);
  if (!found) notFound();
  const { card, author, replies, answer } = found;
  const e = remoteEpisode(uri, card);
  const first = (author.name ?? author.handle?.replace(/^@/, "").split("@")[0] ?? "them").split(/\s+/)[0];
  const target = { uri, name: first };
  const me = getProfile();

  return (
    <div className="min-h-screen overflow-x-clip pb-28">
      <AppHeader
        handle={config.displayHandle}
        me={me}
        unread={unreadCount()}
        activity={unreadActivityCounts().total}
        authed
        tabs={false}
        back="/"
        folio={{ section: "Podcast", detail: e.show }}
        pill={<ReplyAtButton target={target} track={e.track} pill />}
        action={
          <a href={card.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "secondary", className: "max-sm:h-[34px] max-sm:px-3 max-sm:text-[14px]" })}>
            Original <ExternalLink className="size-3.5" />
          </a>
        }
      />
      <EpisodePage
        episode={e}
        notes={card.notes}
        internal
        start={t && /^\d{1,6}$/.test(t) ? Number(t) : null}
        url={card.url}
        replyTo={target}
        aside={
          <Link href={profileHref(author.handle, author.uri) ?? author.uri} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
            <ActorAvatar src={author.avatar} name={author.name ?? first} handle={author.handle ?? first} size={18} />
            {e.show}
          </Link>
        }
        banner={
          answer && (
            <div className="mb-7 rounded-(--r-media) bg-tile px-4 py-3.5">
              <p className="font-serif text-[20px] leading-snug">{first} answers you in this episode.</p>
              {answer.text && <p className="mt-1 line-clamp-2 font-serif text-[16px] text-ink-2 italic">{answer.text}</p>}
              {answer.at != null && (
                <p className="mt-3">
                  <PlayFrom track={e.track} at={answer.at} variant="default">
                    Play from {formatTime(answer.at)}
                  </PlayFrom>
                </p>
              )}
            </div>
          )
        }
      >
        <EpisodeSection id="replies" title="Replies" aside={replies.length > 0 && String(replies.length)}>
          {replies.length > 0 ? (
            <EpisodeReplies replies={replies} trackOf={() => e.track} now={requestClock()} />
          ) : (
            <p className="py-4 text-[15px] text-muted-foreground">No replies here yet.</p>
          )}
          <p className="border-t pt-4 text-[14px] text-muted-foreground">
            You see the replies that reached you.{" "}
            <a href={card.url} target="_blank" rel="noopener noreferrer" className="font-medium text-highlight hover:underline">
              See the rest on {new URL(card.url).host}
            </a>
          </p>
        </EpisodeSection>
      </EpisodePage>
    </div>
  );
}
