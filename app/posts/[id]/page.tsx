import { isPortrait } from "@/lib/media-shape";
import { StoryCanvas } from "@/components/story-canvas";
import { mediaStyle, secondFrame } from "@/lib/story-style";
import Link from "next/link";
import { ExternalLink, Lock } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { ActorAvatar } from "@/components/actor-avatar";
import { AppHeader, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { HeaderFollow } from "@/components/header-follow";
import { isLocked } from "@/lib/follow-requests";
import { frame, measure } from "@/components/page-frame";
import { TagText } from "@/components/rich-text";
import { PhotoCarousel } from "@/components/photo-carousel";
import { ReactionBar, ReplyList } from "@/components/reading-footer";
import { ShareButton } from "@/components/share-button";
import { repliesTo } from "@/lib/article-page";
import { isAuthed } from "@/lib/auth";
import { emailOn } from "@/lib/email/config";
import { config } from "@/lib/config";
import { episodePath, getPost, type Post } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { reactionsFor } from "@/lib/reactions";
import { relative, requestClock } from "@/lib/relative";
import { isShortNote } from "@/lib/short-note";
import { buttonVariants } from "@/components/ui/button";
import { VideoEmbed } from "@/components/video-embed";
import { LinkCardView } from "@/components/link-card";
import { withoutCardLink } from "@/lib/link-card";
import { ownCardOf, ownLinkCard } from "@/lib/link-cards";
import { OwnQuoteView } from "@/components/quote-card";
import { ownQuote } from "@/lib/quotes";
import { findVideoLink } from "@/lib/video-links";

/**
 * Permalink page for a post. Same URL as the ActivityPub object:
 * browsers get this HTML, federation clients get the JSON — content
 * negotiation through Fedify's proxy decides.
 *
 * Set as a one-paragraph essay, because
 * shared links land here and it should read as her publication, not a
 * status permalink: the shared header, a mono kicker, the note itself in
 * Newsreader at headline size, photos and video at frame width, the
 * essay's byline rule, then the essay's reaction bar, replies and
 * follow box in the reading measure. No card, no handle.
 */
export default async function PostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  const post = getPost(id);
  if (!post) notFound();
  // not published yet: hers alone, whoever it is meant for later
  if (!post.published_at && !(await isAuthed())) notFound();
  // ephemerals are for the owner — a stranger's link 404s instead of peeking
  if (post.kind === "story" && !(await isAuthed())) notFound();
  // followers-only posts are not for the open web; visitors land on her page
  if (post.visibility === "private" && !(await isAuthed())) redirect("/");
  // a published article is read on its own page (same gate there)
  if (post.full_article && post.slug && post.published_at) redirect(`/a/${post.slug}`);
  // so is an episode, from the moment a link names
  const episode = episodePath(post);
  if (episode) {
    const { t } = await searchParams;
    redirect(t && /^\d+$/.test(t) ? `${episode}?t=${t}` : episode);
  }
  const now = requestClock();
  const authed = await isAuthed();
  const profile = getProfile();
  const domain = domainOf(config.displayHandle);
  const first = profile.name.split(/\s+/)[0];
  const url = `${config.origin.replace(/\/$/, "")}/posts/${id}`;
  const replies = repliesTo(id, { publicOnly: !authed });
  const counts = reactionsFor(id);
  const at = post.published_at ?? post.created_at;
  // a styled story shows its text in the story itself, not again above it
  const written = post.kind === "story" && post.story_style ? "" : (post.body?.trim() ?? "");
  const videoLink = post.media.length === 0 ? findVideoLink(written) : null;
  const quote = ownQuote(post.id);
  const card = post.kind === "note" && post.media.length === 0 && !quote ? ownLinkCard(written) : null;
  const text = withoutCardLink(written, card);
  const short = isShortNote(text) && !videoLink;
  const shareTitle = post.title ?? (text ? text.slice(0, 80) : card ? card.title : `${KIND[post.kind] ?? "Post"} by ${profile.name}`);

  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={profile}
        authed={authed}
        tabs={false}
        back="/"
        folio={{ section: <>{KIND[post.kind] ?? "Post"} · {shortDate(at)}</> }}
        action={
          authed ? undefined : (
            <HeaderFollow first={first} />
          )
        }
      />

      <main>
        <article className={`${frame} pt-7 sm:pt-[60px]`}>
          <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
            <span className="text-highlight">
              {KIND[post.kind] ?? "Post"} · <time dateTime={at}>{longDate(at)}</time>
            </span>
            {post.visibility === "private" && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <Lock className="size-3" strokeWidth={2} /> {post.published_at ? "Followers" : "Only you"}
              </span>
            )}
            {post.kind === "story" && post.expires_at && (
              <span className="text-muted-foreground">
                Gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))} min
              </span>
            )}
          </p>

          {post.kind === "article" && (
            <h1 className="mt-3.5 max-w-[920px] font-serif text-[40px] leading-[1] tracking-[-0.022em] text-balance sm:mt-[18px] sm:text-[56px]">
              {post.url ? (
                <a href={post.url} className="hover:underline hover:decoration-1 hover:underline-offset-[6px]">
                  {post.title ?? "Untitled"}
                </a>
              ) : (
                (post.title ?? "Untitled")
              )}
            </h1>
          )}

          {text &&
            (short && post.kind !== "article" ? (
              <h1 className="mt-3.5 max-w-[760px] font-serif text-[27px] leading-[1.2] tracking-[-0.018em] text-pretty whitespace-pre-line break-words sm:mt-[18px] sm:text-[34px]">
                <TagText text={text} />
              </h1>
            ) : (
              <div className="mt-3.5 max-w-[760px] space-y-[0.7em] font-serif text-[20px] leading-[1.45] text-pretty break-words sm:mt-[18px] sm:text-[23px]">
                {text.split(/\n\s*\n+/).map((p, i) => (
                  <p key={i} className="whitespace-pre-line">
                    <TagText text={p.trim()} />
                  </p>
                ))}
              </div>
            ))}

          {videoLink && <VideoEmbed video={videoLink} className="mt-5 max-w-[760px]" />}
          {card && <LinkCardView card={card} className="mt-5 max-w-[560px]" />}
          {quote && <OwnQuoteView quote={quote} link={ownCardOf(quote.url)} admin={authed} className="mt-5 max-w-[560px]" />}

          {post.url && (
            <a
              href={post.url}
              className={buttonVariants({ className: "mt-5 w-fit" })}
            >
              Read the full piece <ExternalLink className="size-3.5" />
            </a>
          )}

          <Media post={post} />

          {post.kind === "photo" && post.media.some((m) => m.alt_text) && (
            <ol className="mt-2.5 flex max-w-[760px] flex-col gap-1 text-[13.5px] leading-[1.45] text-ink-2">
              {post.media
                .filter((m) => m.alt_text)
                .map((m, i, all) => (
                  <li key={m.id}>
                    {all.length > 1 && <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">{i + 1}</span>}
                    {m.alt_text}
                  </li>
                ))}
            </ol>
          )}

          <div className="mt-[22px] flex items-center gap-3.5 border-t border-b border-t-foreground py-4 sm:mt-8">
            <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={40} />
            <span className="min-w-0 flex-1 leading-tight">
              <Link href="/" className="block truncate text-[14.5px] font-semibold hover:underline">
                {profile.name}
              </Link>
              <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13.5px] text-muted-foreground tabular-nums">
                <span>{domain}</span>
                <span aria-hidden>·</span>
                <time dateTime={at}>{relative(at, now)}</time>
              </span>
            </span>
            {post.published_at && <ShareButton url={url} title={shareTitle} className="max-sm:hidden" />}
          </div>
        </article>

        <footer className={`${measure} mt-10 px-(--gutter) sm:mt-12 sm:px-0`}>
          {post.published_at && <ReactionBar counts={counts} replies={replies.length} href={authed ? "/activity" : "#follow"} url={url} title={shareTitle} />}
          <ReplyList replies={replies} now={now} className="mt-11" />
          {!authed && (
            <div className="mt-11">
              <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domain} approves={isLocked()} byEmail={emailOn()} />
            </div>
          )}
        </footer>
      </main>
    </div>
  );
}

/** the kicker's first word */
const KIND: Record<string, string> = { note: "Note", photo: "Photo", video: "Video", story: "Story", article: "Link" };

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Photos, video or the story itself, at frame width, never taller than 80% of the window. */
function Media({ post }: { post: Post }) {
  const video = post.media.find((m) => m.media_type === "video");
  if (post.kind === "story" && post.story_style) {
    const still = post.media.find((m) => m.media_type !== "video");
    const pair = post.story_style.look === "two" ? post.media.filter((m) => m.media_type !== "video")[1] : undefined;
    return (
      <div className="mx-auto mt-8 aspect-[9/16] h-[min(80vh,860px)] max-w-full overflow-hidden rounded-(--r-media)">
        <StoryCanvas
          style={post.story_style}
          body={post.body}
          topInset={false}
          media2={
            pair ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={pair.path} alt={pair.alt_text ?? ""} className="size-full" style={mediaStyle(secondFrame(post.story_style))} />
            ) : null
          }
          media={
            video ? (
              <video src={video.path} poster={still?.path} autoPlay muted loop playsInline controls className="size-full" style={mediaStyle(post.story_style)} />
            ) : still ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={still.path} alt={still.alt_text ?? ""} className="size-full" style={mediaStyle(post.story_style)} />
            ) : null
          }
        />
      </div>
    );
  }
  if (post.kind === "story") {
    return (
      <div className="mt-8">
        {video ? (
          <video controls autoPlay playsInline className="max-h-[80vh] w-full bg-black object-contain sm:rounded-(--r-media)" src={video.path} />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={post.media[0]?.path} alt={post.media[0]?.alt_text ?? ""} className="max-h-[80vh] w-full bg-black object-contain sm:rounded-(--r-media)" />
        )}
      </div>
    );
  }
  if (post.kind === "photo") {
    return (
      <div className="mt-8 max-sm:-mx-(--gutter)">
        <PhotoCarousel postId={post.id} media={post.media} linked={false} whole />
      </div>
    );
  }
  if (post.kind !== "video" || !video) return null;
  // older sample posts store the poster as an image-mime "video" row.
  const playable = !video.mime.startsWith("image/");
  const poster = post.media.find((m) => m.media_type !== "video") ?? (!playable ? video : null);
  return (
    <div className="mt-8 max-sm:-mx-(--gutter)">
      {playable && isPortrait(video) ? (
        // a portrait clip at its own shape, centred, no black bars
        <video controls preload="metadata" className="mx-auto max-h-[80vh] w-auto max-w-full sm:rounded-(--r-media)" src={video.path} poster={poster?.path} />
      ) : playable ? (
        <video controls preload="metadata" className="max-h-[80vh] w-full bg-black sm:rounded-(--r-media)" src={video.path} poster={poster?.path} />
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={poster?.path ?? ""} alt={poster?.alt_text ?? ""} className="aspect-video max-h-[80vh] w-full object-cover sm:rounded-(--r-media)" />
      )}
    </div>
  );
}
