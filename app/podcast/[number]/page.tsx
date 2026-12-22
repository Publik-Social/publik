import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { AppHeader, domainOf } from "@/components/app-header";
import { EpisodePage, EpisodeSection } from "@/components/episode-page";
import { EpisodeReplies } from "@/components/episode-replies";
import { FollowCta } from "@/components/follow-cta";
import { MomentButton } from "@/components/listen-button";
import { PostAdmin } from "@/components/post-admin";
import { buttonVariants } from "@/components/ui/button";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { ownEpisode } from "@/lib/episode-view";
import { isLocked } from "@/lib/follow-requests";
import { answeredIn, byMoment, enclosurePath, episodeReplies, feedUrl, getEpisode, getShow, origin, pictureOf } from "@/lib/podcast";
import type { Post } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { reactionsFor } from "@/lib/reactions";
import { requestClock } from "@/lib/relative";
import { unreadCount } from "@/lib/social";
import { parseTime } from "@/lib/time-code";

type Props = { params: Promise<{ number: string }>; searchParams: Promise<{ t?: string; new?: string }> };

/** Followers-only episodes are for her alone on the web, as other posts are. */
async function readable(number: string): Promise<Post | null> {
  const post = getEpisode(number);
  return post?.published_at && (post.visibility === "public" || (await isAuthed())) ? post : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params;
  const post = await readable(number);
  if (!post) return {};
  const show = getShow();
  const url = `${origin()}/podcast/${number}`;
  const description = post.episode!.quote ?? (post.body?.slice(0, 200) || show?.about);
  const picture = pictureOf(post);
  return {
    title: post.title ?? `Episode ${number}`,
    description,
    alternates: {
      canonical: url,
      types: {
        "application/activity+json": `${origin()}/posts/${post.id}`,
        ...(show && { "application/rss+xml": [{ url: feedUrl(), title: show.title }] }),
      },
    },
    openGraph: {
      type: "article",
      url,
      title: post.title ?? undefined,
      description,
      siteName: show?.title,
      publishedTime: post.published_at ?? undefined,
      ...(picture && { images: [{ url: origin() + picture.path }] }),
      ...(post.visibility === "public" && { audio: [{ url: origin() + enclosurePath(post) }] }),
    },
    other: { "fediverse:creator": config.displayHandle.replace(/^@/, "") },
  };
}

/** An episode: the page is the player, and replies follow the episode's order. */
export default async function OwnEpisodePage({ params, searchParams }: Props) {
  const { number } = await params;
  const { t, new: fresh } = await searchParams;
  const post = await readable(number);
  if (!post) notFound();
  const authed = await isAuthed();
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const e = ownEpisode(post)!;
  const url = `${origin()}${e.href}`;
  const replies = episodeReplies(post, { publicOnly: !authed }).sort(byMoment);
  const answered = answeredIn(post, { publicOnly: !authed });
  const start = t && /^\d{1,6}$/.test(t) ? Number(t) : t ? parseTime(t) : null;
  const isPublic = post.visibility === "public";

  return (
    <div className="min-h-screen overflow-x-clip pb-28">
      <AppHeader
        handle={config.displayHandle}
        me={profile}
        unread={authed ? unreadCount() : 0}
        activity={authed ? unreadActivityCounts().total : 0}
        authed={authed}
        tabs={false}
        back="/podcast"
        folio={{ section: "Podcast", detail: e.show }}
        action={
          authed ? undefined : (
            <a href="#follow" className={buttonVariants({ className: "max-sm:h-[34px] max-sm:px-3 max-sm:text-[14px]" })}>
              Follow {first}
            </a>
          )
        }
      />
      <EpisodePage
        episode={e}
        notes={post.body?.trim() ?? ""}
        internal={authed}
        start={start}
        url={isPublic ? url : null}
        replyTo={null}
        aside={
          <>
            <Link href="/podcast" className="text-muted-foreground hover:text-foreground">
              {e.show}
            </Link>
            {!isPublic && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <Lock className="size-3" strokeWidth={2} /> Followers only
              </span>
            )}
          </>
        }
        banner={fresh && authed ? <Published isPublic={isPublic} firstOne={post.episode!.number === 1} /> : undefined}
      >
        {authed && (
          <div className="mt-8 border-t pt-3">
            {isPublic && (
              <p className="text-[14px] text-muted-foreground tabular-nums">
                {downloads(post.episode!.downloads)}. That’s all Publik counts, nothing about who listened.
              </p>
            )}
            <PostAdmin post={post} url={url} reactions={reactionsFor(post.id)} />
          </div>
        )}
        {answered.length > 0 && (
          <EpisodeSection title="Answered in this episode">
            <ul>
              {answered.map((a) => (
                <li key={a.uri} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 border-t py-4 first:border-t-0">
                  <ActorAvatar src={a.avatar} name={a.name} handle={a.handle ?? a.name} size={32} />
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium">{a.name}</p>
                    <p className="mt-0.5 line-clamp-4 font-serif text-[17.5px] leading-[1.42]">
                      {a.at != null && <MomentButton track={e.track} at={a.at} />}
                      {a.text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </EpisodeSection>
        )}
        {(replies.length > 0 || authed) && (
          <EpisodeSection id="replies" title="Replies" aside={replies.length > 0 && String(replies.length)}>
            {replies.length > 0 ? (
              <EpisodeReplies replies={replies} trackOf={() => e.track} now={requestClock()} tools={authed} />
            ) : (
              <p className="py-4 text-[15px] text-muted-foreground">Nobody has replied yet. Replies that name a moment are shown in the order of the episode.</p>
            )}
          </EpisodeSection>
        )}
        {!authed && (
          <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domainOf(config.displayHandle)} approves={isLocked()} byEmail={emailOn()} />
        )}
      </EpisodePage>
    </div>
  );
}

const downloads = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "download" : "downloads"}`;

/** Right after publishing: where it went, and the first time how to get listed. */
function Published({ isPublic, firstOne }: { isPublic: boolean; firstOne: boolean }) {
  return (
    <div role="status" className="mb-7 rounded-(--r-media) bg-tile px-4 py-3.5 text-[15px]">
      <p className="font-medium">{isPublic ? "It’s out. Your followers have it, and it’s in your podcast feed." : "It’s out, to your followers only."}</p>
      {isPublic && firstOne && (
        <p className="mt-1 text-ink-2">
          Next, put the show in Spotify and Apple Podcasts. You do it once, and new episodes arrive there by themselves.{" "}
          <Link href="/settings/podcast#listing" className="font-medium text-highlight hover:underline">
            Get listed
          </Link>
        </p>
      )}
    </div>
  );
}
