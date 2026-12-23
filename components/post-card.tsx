import { videoFrame } from "@/lib/media-shape";
import Link from "next/link";
import { Clock, CornerDownRight, ExternalLink, Lock, Play } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { EpisodePost } from "@/components/episode-post";
import { PhotoCarousel } from "@/components/photo-carousel";
import { PostAdmin } from "@/components/post-admin";
import { VideoThumb } from "@/components/video-thumb";
import { postTime } from "@/lib/relative";
import { episodePath, type Post } from "@/lib/posts";
import { ownEpisode } from "@/lib/episode-view";
import { config } from "@/lib/config";
import { reactionsFor } from "@/lib/reactions";
import { isShortNote, SHORT_NOTE_CLASS, NOTE_CLASS } from "@/lib/short-note";

export function PostCard({
  post,
  now,
  admin = false,
  avatarName,
  avatarSrc,
  handle = config.displayHandle,
}: {
  post: Post;
  now: number;
  admin?: boolean;
  avatarName?: string;
  avatarSrc?: string | null;
  /** whose post it is (publik.social's sample people); defaults to hers */
  handle?: string;
}) {
  const name = avatarName ?? config.actorName ?? config.handle;
  const episode = ownEpisode(post);

  return (
    <article className="flex gap-3.5 py-5">
      <ActorAvatar src={avatarSrc} name={name} handle={handle} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 leading-5">
          <span className="truncate text-[15px] font-semibold text-foreground">{name}</span>
          <span className="text-[13.5px] text-muted-foreground">
            {postTime(post.published_at ?? post.created_at, now)}
          </span>
          {post.edited_at && (
            <span
              className="text-[13px] text-muted-foreground"
              title={`Edited ${new Date(post.edited_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC`}
            >
              · edited
            </span>
          )}
          {post.visibility === "private" && (
            <span className="flex items-center text-muted-foreground" title="Followers only">
              <Lock className="size-3" aria-label="Followers only" />
            </span>
          )}
          {post.kind === "story" && post.expires_at && (
            <span className="flex items-center gap-1 text-[13px] text-muted-foreground">
              <Clock className="size-3" />
              {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m left
            </span>
          )}
        </div>

        {post.in_reply_to && (
          <a
            href={post.in_reply_to}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 flex w-fit max-w-full items-center gap-1 truncate text-[13px] text-muted-foreground hover:text-foreground"
          >
            <CornerDownRight className="size-3.5 shrink-0" />
            Replying to <span className="truncate font-medium text-highlight">{post.reply_to_handle ?? "a post"}</span>
          </a>
        )}
        {post.full_article && post.slug ? (
          <ArticleCard post={post} slug={post.slug} />
        ) : (
          post.kind === "article" &&
          post.url === null &&
          post.title && <h2 className="mt-1.5 font-serif text-[25px] leading-[1.1] tracking-[-0.02em]">{post.title}</h2>
        )}
        {episode && <EpisodePost episode={episode} />}
        {post.body &&
          !episode &&
          !post.full_article &&
          (post.kind === "note" && !post.in_reply_to && isShortNote(post.body) ? (
            <p className={`mt-1.5 whitespace-pre-line break-words text-foreground ${SHORT_NOTE_CLASS}`}>{post.body}</p>
          ) : (
            <p className={`mt-1 whitespace-pre-line break-words text-pretty text-foreground ${NOTE_CLASS}`}>{post.body}</p>
          ))}
        {post.kind === "article" && post.url && (
          <a
            href={post.url}
            className="mt-3 flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{post.title ?? "Untitled"}</span>
              <span className="block truncate text-xs text-muted-foreground">{post.url.replace(/^https?:\/\//, "")}</span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
          </a>
        )}
        {post.kind === "video" &&
          (() => {
            const videoRow = post.media.find((m) => m.media_type === "video");
            if (!videoRow) return null;
            // Spike-era seeds store the poster as an image-mime "video" row.
            const playable = !videoRow.mime.startsWith("image/");
            const poster = post.media.find((m) => m.media_type !== "video") ?? (!playable ? videoRow : undefined);
            if (!playable) {
              return (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={poster?.path ?? ""}
                  alt={poster?.alt_text ?? ""}
                  className="mt-3 aspect-video w-full rounded-(--r-media) object-cover"
                />
              );
            }
            return (
              <Link
                href={`/posts/${post.id}`}
                className={`group relative mt-3 block w-full overflow-hidden rounded-(--r-media) bg-muted ${videoFrame(videoRow)}`}
                aria-label="Open video"
              >
                <VideoThumb
                  src={videoRow.path}
                  poster={poster?.path}
                  alt={poster?.alt_text ?? videoRow.alt_text}
                  className="transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex size-14 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform group-hover:scale-105">
                    <Play className="ml-0.5 size-6 fill-current" />
                  </span>
                </span>
              </Link>
            );
          })()}
        {post.kind === "photo" && (
          <div className="mt-3">
            <PhotoCarousel postId={post.id} media={post.media} />
          </div>
        )}
        {admin && (
          <PostAdmin post={post} url={postUrl(post)} reactions={reactionsFor(post.id)} />
        )}
      </div>
    </article>
  );
}

/** Where a post is read: an article at /a/{slug}, an episode at /podcast/{number}, everything else at /posts/{id}. */
export function postUrl(post: Pick<Post, "id" | "full_article" | "slug" | "episode">): string {
  const origin = config.origin.replace(/\/$/, "");
  return post.full_article && post.slug ? `${origin}/a/${post.slug}` : `${origin}${episodePath(post) ?? `/posts/${post.id}`}`;
}

/**
 * An article in her archive (design round 3): the cover, an accent kicker
 * with the reading time, the title in the display serif and the dek in
 * italic. No box: the whole block is the link.
 */
function ArticleCard({ post, slug }: { post: Post; slug: string }) {
  // the subtitle, or else the opening paragraph (not captions run together)
  const teaser = post.subtitle ?? post.body.split(/\n\s*\n/)[0].slice(0, 320);
  return (
    <Link href={`/a/${slug}`} className="group mt-3 block">
      {post.cover && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={post.cover.path} alt="" className="aspect-[2/1] w-full rounded-(--r-media) bg-muted object-cover" />
      )}
      <span className={`block font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase ${post.cover ? "mt-4" : "mt-1"}`}>
        Essay · {post.reading_minutes} min
      </span>
      <span className="mt-1.5 line-clamp-3 block font-serif text-[30px] leading-[1.04] tracking-[-0.022em] text-balance text-foreground group-hover:underline group-hover:decoration-1 group-hover:underline-offset-[5px]">
        {post.title ?? "Untitled"}
      </span>
      {teaser && (
        <span className="mt-2 line-clamp-3 block font-serif text-[17px] leading-[1.45] text-muted-foreground italic">{teaser}</span>
      )}
    </Link>
  );
}
