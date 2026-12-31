import { videoFrame } from "@/lib/media-shape";
import Link from "next/link";
import { CornerDownRight, ExternalLink, Lock, Pin, Play } from "lucide-react";
import { PostAdmin } from "@/components/post-admin";
import { VideoThumb } from "@/components/video-thumb";
import { LikeMark, ReplyMark, RepostMark } from "@/components/icons";
import { postUrl } from "@/components/post-card";
import { postTime } from "@/lib/relative";
import { reactionsFor, type Reactions } from "@/lib/reactions";
import { NOTE_CLASS } from "@/lib/short-note";
import { TagLine } from "@/components/tag-line";
import { splitTrailingHashtags } from "@/lib/hashtags";
import { episodeKicker, EpisodePost } from "@/components/episode-post";
import { ownEpisode } from "@/lib/episode-view";
import { RichText, TagText } from "@/components/rich-text";
import { VideoEmbed } from "@/components/video-embed";
import { LinkCardView } from "@/components/link-card";
import { withoutCardLink } from "@/lib/link-card";
import { ownCardOf, ownLinkCard } from "@/lib/link-cards";
import { OwnQuoteView } from "@/components/quote-card";
import { ownQuote } from "@/lib/quotes";
import { findVideoLink } from "@/lib/video-links";
import { FramedImage } from "@/components/framed-image";
import { episodePath, type Post } from "@/lib/posts";

/**
 * One post in her archive, set as a page rather than a feed: it is her page, so no avatar or name, just a caps kicker for the
 * kind and the time, the content, and what came back. `lead` is the large
 * treatment the newest essay gets at the top.
 */
export function ArchiveItem({ post, now, admin, lead = false, pinned = false }: { post: Post; now: number; admin: boolean; lead?: boolean; /** in the pinned block at the top: says so */ pinned?: boolean }) {
  const reactions = reactionsFor(post.id);
  const href = post.full_article && post.slug ? `/a/${post.slug}` : (episodePath(post) ?? `/posts/${post.id}`);
  const when = postTime(post.published_at ?? post.created_at, now);

  const kicker =
    post.full_article ? `Essay · ${post.reading_minutes} min`
    : post.episode ? episodeKicker(post.episode.number, post.episode.seconds)
    : post.in_reply_to ? "Reply"
    : post.kind === "article" ? "Link"
    : post.kind === "photo" ? "Photo"
    : post.kind === "video" ? "Video"
    : "Note";

  const meta = (
    <div className="flex items-baseline justify-between gap-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
      <span className="flex items-center gap-2 text-highlight">
        {pinned && (
          <span className="flex items-center gap-1">
            <Pin className="size-3" strokeWidth={2} aria-hidden />
            Pinned ·
          </span>
        )}
        {kicker}
        {post.supporters && <span className="text-muted-foreground">Supporters</span>}
        {post.visibility === "private" && (
          <span className="flex items-center gap-1 text-muted-foreground" title="Followers">
            <Lock className="size-3" strokeWidth={2} aria-label="Followers" />
          </span>
        )}
      </span>
      <Link href={href} className="text-muted-foreground tabular-nums hover:text-foreground">
        {when}
        {post.edited_at ? " · edited" : ""}
      </Link>
    </div>
  );

  if (lead && post.full_article && post.slug) {
    const teaser = post.subtitle ?? post.body.split(/\n\s*\n/)[0].slice(0, 320);
    return (
      <article className="border-b pt-[26px] pb-[22px]">
        {post.cover && (
          <Link href={href} className="mb-[18px] block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.cover.path} alt="" className="aspect-[16/7] w-full rounded-(--r-media) bg-muted object-cover" />
          </Link>
        )}
        {meta}
        <h3 className="mt-3.5 max-w-[17ch] font-display text-[34px] leading-none tracking-[-0.022em] text-balance sm:text-[48px]">
          <Link href={href} className="hover:underline hover:decoration-1 hover:underline-offset-[6px]">
            {post.title ?? "Untitled"}
          </Link>
        </h3>
        {teaser && <p className="mt-3 max-w-[52ch] font-serif text-[17px] leading-[1.5] text-ink-2">{teaser}</p>}
        <div className="mt-[18px] flex flex-wrap items-center justify-between gap-3">
          <Link href={href} className="inline-flex items-center gap-1.5 border-b border-current pb-[3px] text-[14px] font-medium">
            Read the essay <span aria-hidden>→</span>
          </Link>
          <Acts post={post} reactions={reactions} admin={admin} lead />
        </div>
      </article>
    );
  }

  return (
    <article className="flex min-w-0 flex-col py-[22px]">
      {meta}
      {post.in_reply_to && (
        <a
          href={post.in_reply_to}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 flex w-fit max-w-full items-center gap-1 truncate text-[13px] text-muted-foreground hover:text-foreground"
        >
          <CornerDownRight className="size-3.5 shrink-0" />
          to <span className="truncate font-medium text-highlight">{post.reply_to_handle ?? "a post"}</span>
        </a>
      )}
      <Body post={post} href={href} admin={admin} />
      <div className="mt-3">
        <Acts post={post} reactions={reactions} admin={admin} />
      </div>
    </article>
  );
}

function Body({ post, href, admin }: { post: Post; href: string; admin: boolean }) {
  // the hashtag pile a post ends with becomes one quiet line under it, as in the feed
  const { text: body, tags } = splitTrailingHashtags(post.body);
  if (post.full_article && post.slug) {
    const teaser = post.subtitle ?? post.body.split(/\n\s*\n/)[0].slice(0, 220);
    return (
      <Link href={href} className="group mt-4 block">
        {post.cover && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={post.cover.path} alt="" loading="lazy" className="mb-3 aspect-[16/10] w-full rounded-(--r-media) bg-muted object-cover" />
        )}
        <span className="block font-display text-[27px] leading-[1.04] tracking-[-0.02em] text-balance group-hover:underline group-hover:decoration-1 group-hover:underline-offset-[5px]">
          {post.title ?? "Untitled"}
        </span>
        {teaser && <span className="mt-2 line-clamp-3 font-serif text-[15.5px] leading-[1.45] text-ink-2">{teaser}</span>}
      </Link>
    );
  }
  const episode = ownEpisode(post);
  if (episode) return <EpisodePost episode={episode} kicker={false} />;
  if (post.kind === "photo" && post.media.length > 0) {
    const first = post.media[0];
    return (
      <>
        <Link href={href} className="mt-3 block">
          <FramedImage src={first.path} alt={first.alt_text ?? ""} className="rounded-(--r-media) bg-muted" />
        </Link>
        {(body || post.media.length > 1) && (
          <p className="mt-2.5 flex justify-between gap-3 text-[13.5px] text-muted-foreground">
            {body ? <em className="font-serif text-[14px] text-ink-2"><TagText text={body} /></em> : <span />}
            {post.media.length > 1 && <span className="shrink-0">1 of {post.media.length}</span>}
          </p>
        )}
        <TagLine tags={tags} />
      </>
    );
  }
  if (post.kind === "video") {
    const video = post.media.find((m) => m.media_type === "video");
    const poster = post.media.find((m) => m.media_type !== "video");
    return (
      <>
        <Link href={href} className={`group relative mt-3 block w-full overflow-hidden rounded-(--r-media) bg-muted ${videoFrame(video)}`} aria-label="Open video">
          {video && !video.mime.startsWith("image/") ? (
            <VideoThumb src={video.path} poster={poster?.path} alt={poster?.alt_text ?? video.alt_text} />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={(poster ?? video)?.path ?? ""} alt="" loading="lazy" className="size-full object-cover" />
          )}
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
              <Play className="ml-0.5 size-5 fill-current" />
            </span>
          </span>
        </Link>
        {body && <p className="mt-2.5 font-serif text-[14px] text-ink-2 italic"><TagText text={body} /></p>}
        <TagLine tags={tags} />
      </>
    );
  }
  if (post.kind === "article" && post.url) {
    return (
      <>
        <a href={post.url} className="group mt-4 block">
          <span className="block font-display text-[24px] leading-[1.08] tracking-[-0.02em] group-hover:underline">{post.title ?? "Untitled"}</span>
          <span className="mt-1.5 flex items-center gap-1 text-[13.5px] text-muted-foreground">
            {post.url.replace(/^https?:\/\//, "").split("/")[0]} <ExternalLink className="size-3" />
          </span>
          {body && <span className={`mt-2 block text-foreground ${NOTE_CLASS}`}>{body}</span>}
        </a>
        <TagLine tags={tags} />
      </>
    );
  }
  const text = body || post.title || "";
  const videoLink = post.media.length === 0 ? findVideoLink(text) : null;
  const quote = ownQuote(post.id);
  const card = post.media.length === 0 && !quote ? ownLinkCard(text) : null;
  const words = withoutCardLink(text, card);
  return (
    <>
      {words && <p className={`mt-2.5 text-pretty whitespace-pre-line break-words ${NOTE_CLASS}`}><RichText text={words} internal={admin} tags /></p>}
      {card && <LinkCardView card={card} className="mt-3" />}
      {quote && <OwnQuoteView quote={quote} link={ownCardOf(quote.url)} admin={admin} className="mt-3" />}
      <TagLine tags={tags} />
      {videoLink && <VideoEmbed video={videoLink} className="mt-3" />}
    </>
  );
}

/** reply · repost · like counts (what came back), and her ⋯ menu when signed in */
function Acts({ post, reactions, admin, lead = false }: { post: Post; reactions: Reactions; admin: boolean; lead?: boolean }) {
  const items = [
    { n: reactions.replies, Icon: ReplyMark, one: "reply", many: "replies" },
    { n: reactions.boosts, Icon: RepostMark, one: "repost", many: "reposts" },
    { n: reactions.likes, Icon: LikeMark, one: "like", many: "likes" },
  ];
  return (
    <div className={`flex min-w-0 items-center gap-6 text-[13.5px] text-muted-foreground ${lead ? "ml-auto" : "flex-1"}`}>
      <span className="flex items-center gap-6" aria-label={items.map((i) => `${i.n} ${i.n === 1 ? i.one : i.many}`).join(", ")}>
        {items.map(({ n, Icon, one }) => (
          <span key={one} className="flex items-center gap-1.5">
            <Icon className="size-[18px]" strokeWidth={1.5} />
            {n > 0 && <span className="tabular-nums">{n}</span>}
          </span>
        ))}
      </span>
      {admin && (
        <span className={lead ? "-ml-2" : "ml-auto"}>
          <PostAdmin post={post} url={postUrl(post)} reactions={reactions} showStats={false} />
        </span>
      )}
    </div>
  );
}
