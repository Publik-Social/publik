"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import { OverlayShell } from "@/components/overlay-shell";
import { MediaViewer } from "@/components/media-viewer";
import { FramedImage } from "@/components/framed-image";
import { ActorAvatar } from "@/components/actor-avatar";
import { BoostButton } from "@/components/boost-button";
import { RepostMark } from "@/components/icons";
import { TagLine } from "@/components/tag-line";
import { splitTrailingHashtags } from "@/lib/hashtags";
import { AudioAttachment } from "@/components/audio-attachment";
import { EpisodePost } from "@/components/episode-post";
import { plainTrack, remoteEpisode } from "@/lib/episode-remote";
import { RemoteArticleCard } from "@/components/remote-article-card";
import { RichText } from "@/components/rich-text";
import { VideoEmbed } from "@/components/video-embed";
import { findVideoLink } from "@/lib/video-links";
import { relative } from "@/lib/relative";
import { NOTE_CLASS } from "@/lib/short-note";
import { profileHref } from "@/lib/people-href";
import type { Repost } from "@/lib/reposts";

/** a click on the card opens the overlay, unless it was on a link or button inside */
const opens = (e: React.MouseEvent) => !(e.target as HTMLElement).closest("a, button");

/** "mirah.se" from "@mira@mirah.se" */
const domainOf = (handle: string | null) => (handle ? (handle.split("@").filter(Boolean).pop() ?? null) : null);
const hostOf = (uri: string) => {
  try {
    return new URL(uri).host;
  } catch {
    return null;
  }
};

/**
 * Something she reposted, in her archive (Everything): the caps kicker
 * reads "Repost", then whose post it is and what it says, from the copy
 * that reached this server. Clicking it opens the post in an overlay, as
 * her own posts do; the original is a link from there. Signed in, the
 * repost mark undoes it.
 *
 * Visitors see it as a quotation: the text first, then
 * "— Name, domain" underneath, no avatar. A publication quotes people;
 * only a timeline reposts them. Her signed-in pages keep the byline on
 * top, so the home page is unchanged.
 */
export function RepostItem({ repost, now, admin }: { repost: Repost; now: number; admin: boolean }) {
  const { author } = repost;
  const name = author.name?.replace(/:[\w-]+:/g, "").trim() || author.handle || hostOf(author.uri) || "Someone";
  const who = admin ? profileHref(author.handle, author.uri) : author.uri;
  const { article } = repost;
  // an essay's cover stands in its card
  const image = article ? undefined : repost.media.find((m) => m.type === "image");
  /** what the media viewer can show */
  const pictures = repost.media.filter((m) => m.type !== "audio");
  // on the card the closing hashtags fold into one quiet line, as in the feed; opened, the post reads as written
  const full = repost.text;
  const { text, tags } = splitTrailingHashtags(full ?? "");
  const original = repost.url ?? repost.object_uri;
  const videoLink = !article && repost.media.length === 0 ? findVideoLink(text) : null;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const byline = (
    <span className="flex min-w-0 items-baseline gap-2">
      {who ? (
        admin ? (
          <Link href={who} className="truncate text-[14px] font-semibold hover:underline">
            {name}
          </Link>
        ) : (
          <a href={who} target="_blank" rel="nofollow noopener noreferrer" className="truncate text-[14px] font-semibold hover:underline">
            {name}
          </a>
        )
      ) : (
        <span className="truncate text-[14px] font-semibold">{name}</span>
      )}
      {author.handle && <span className="truncate text-[13.5px] text-muted-foreground">{domainOf(author.handle)}</span>}
    </span>
  );

  return (
    <article className="flex min-w-0 flex-col py-[22px]">
      <div className="flex items-baseline justify-between gap-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
        <span className="flex items-center gap-1.5 text-highlight">
          <RepostMark className="size-3" strokeWidth={2} />
          Repost
        </span>
        <button type="button" onClick={() => setOpen(true)} className="font-medium text-muted-foreground uppercase tabular-nums hover:text-foreground">
          {relative(repost.at, now)}
        </button>
      </div>
      {admin && (
        <div className="mt-3 flex min-w-0 items-center gap-2.5">
          <ActorAvatar src={author.avatar} name={name} handle={author.handle ?? name} size={28} />
          {byline}
        </div>
      )}
      <div className="cursor-pointer" onClick={(e) => opens(e) && setOpen(true)}>
      {repost.episode ? (
        <EpisodePost episode={remoteEpisode(repost.object_uri, repost.episode, admin)} />
      ) : article ? (
        // she reads it in Publik; visitors go to where it was published
        <RemoteArticleCard
          article={article}
          asPage
          byline={admin}
          readHref={admin ? `/read?uri=${encodeURIComponent(repost.object_uri)}` : null}
          teaser={article.subtitle ?? text}
          image={article.image ?? repost.media.find((m) => m.type === "image")?.url ?? null}
        />
      ) : text ? (
        <div className={`mt-2.5 line-clamp-6 space-y-2 text-pretty break-words ${NOTE_CLASS}`}>
          {text.split(/\n\s*\n+/).map((p, i) => (
            <p key={i} className="whitespace-pre-line">
              <RichText text={p.trim()} mentions={repost.mentions} internal={admin} />
            </p>
          ))}
        </div>
      ) : (
        !image && (
          <button type="button" onClick={() => setOpen(true)} className="mt-2.5 text-left text-[14.5px] text-muted-foreground hover:text-foreground">
            Open the post
          </button>
        )
      )}
      {!article && <TagLine tags={tags} link={admin} />}
      {!repost.episode &&
        repost.media
          .filter((m) => m.type === "audio")
          .map((m) => <AudioAttachment key={m.url} track={{ ...plainTrack(repost.object_uri, m, name), href: original }} />)}
      {image && (
        <FramedImage src={image.url} alt={image.alt ?? ""} className="mt-3 rounded-(--r-media) bg-muted" />
      )}
      {videoLink && <VideoEmbed video={videoLink} className="mt-3" />}
      </div>
      {!admin && <Attribution name={name} href={who} domain={domainOf(author.handle)} />}
      {admin && (
        <div className="-ml-2 mt-2">
          <BoostButton objectUri={repost.object_uri} initialBoosted boostable />
        </div>
      )}
      {open && pictures.length > 0 && (
        // a reposted photo or video opens in the media viewer, like everything else with media
        <MediaViewer
          items={(() => {
            const video = repost.media.find((m) => m.type === "video");
            return video
              ? [{ url: video.url, type: "video" as const, alt: video.alt, poster: repost.media.find((m) => m.type === "image")?.url }]
              : pictures.map((m) => ({ url: m.url, type: "image" as const, alt: m.alt }));
          })()}
          author={{ name, handle: author.handle, avatar: author.avatar }}
          time={`reposted ${relative(repost.at, now)}`}
          caption={full || null}
          tags={admin}
          link={{ href: original, label: "Open original", external: true }}
          onClose={close}
        />
      )}
      {open && pictures.length === 0 && (
        <OverlayShell label={`Post by ${name}, reposted`} onClose={close}>
          <div className="flex items-center gap-2.5">
            <ActorAvatar src={author.avatar} name={name} handle={author.handle ?? name} size={36} />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              {byline}
              <span className="mt-0.5 flex items-center gap-1 text-[13.5px] text-muted-foreground">
                <RepostMark className="size-3" strokeWidth={2} /> Reposted {relative(repost.at, now)}
              </span>
            </span>
            <button
              type="button"
              onClick={close}
              aria-label="Close overlay"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>
          {full && (
            <div className={`space-y-2 text-pretty break-words text-foreground ${NOTE_CLASS}`}>
              {full.split(/\n\s*\n+/).map((p, i) => (
                <p key={i} className="whitespace-pre-line">
                  <RichText text={p.trim()} mentions={repost.mentions} internal={admin} />
                </p>
              ))}
            </div>
          )}
          {videoLink && <VideoEmbed video={videoLink} />}
          <a
            href={original}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1 border-t pt-3 text-[13.5px] text-muted-foreground hover:text-foreground"
          >
            Open the original <ExternalLink className="size-3.5" />
          </a>
        </OverlayShell>
      )}
    </article>
  );
}

/** "— Ada Holm, mastodon.social" under a quoted repost (visitors). */
function Attribution({ name, href, domain }: { name: string; href: string | null; domain: string | null }) {
  return (
    <p className="mt-3 min-w-0 truncate text-[13.5px] text-muted-foreground">
      <span aria-hidden>&mdash;&thinsp;</span>
      {href ? (
        <a href={href} target="_blank" rel="nofollow noopener noreferrer" className="font-medium text-foreground hover:underline">
          {name}
        </a>
      ) : (
        <span className="font-medium text-foreground">{name}</span>
      )}
      {domain && <>, {domain}</>}
    </p>
  );
}
