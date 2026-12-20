"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import { OverlayShell } from "@/components/overlay-shell";
import { MediaViewer } from "@/components/media-viewer";
import { ActorAvatar } from "@/components/actor-avatar";
import { BoostButton } from "@/components/boost-button";
import { RepostMark } from "@/components/icons";
import { RichText } from "@/components/rich-text";
import { relative } from "@/lib/relative";
import { isShortNote } from "@/lib/short-note";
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
 */
export function RepostItem({ repost, now, admin }: { repost: Repost; now: number; admin: boolean }) {
  const { author } = repost;
  const name = author.name?.replace(/:[\w-]+:/g, "").trim() || author.handle || hostOf(author.uri) || "Someone";
  const who = admin ? profileHref(author.handle, author.uri) : author.uri;
  const image = repost.media.find((m) => m.type === "image");
  const text = repost.text;
  const short = text && !image && isShortNote(text) && text.length <= 120 && !/https?:\/\//.test(text);
  const original = repost.url ?? repost.object_uri;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const byline = (
    <span className="flex min-w-0 items-baseline gap-2">
      {who ? (
        admin ? (
          <Link href={who} className="truncate text-[13.5px] font-semibold hover:underline">
            {name}
          </Link>
        ) : (
          <a href={who} target="_blank" rel="nofollow noopener noreferrer" className="truncate text-[13.5px] font-semibold hover:underline">
            {name}
          </a>
        )
      ) : (
        <span className="truncate text-[13.5px] font-semibold">{name}</span>
      )}
      {author.handle && <span className="truncate text-[12.5px] text-muted-foreground">{domainOf(author.handle)}</span>}
    </span>
  );

  return (
    <article className="flex min-w-0 flex-col py-[22px]">
      <div className="flex items-baseline justify-between gap-2.5 text-[10.5px] font-medium tracking-[0.16em] uppercase">
        <span className="flex items-center gap-1.5 text-highlight">
          <RepostMark className="size-3" strokeWidth={2} />
          Repost
        </span>
        <button type="button" onClick={() => setOpen(true)} className="font-medium tracking-[0.16em] text-muted-foreground uppercase tabular-nums hover:text-foreground">
          {relative(repost.at, now)}
        </button>
      </div>
      <div className="mt-3 flex min-w-0 items-center gap-2.5">
        <ActorAvatar src={author.avatar} name={name} handle={author.handle ?? name} size={28} />
        {byline}
      </div>
      <div className="cursor-pointer" onClick={(e) => opens(e) && setOpen(true)}>
      {text ? (
        short ? (
          <p className="mt-2.5 font-serif text-[23px] leading-[1.15] tracking-[-0.018em] text-balance whitespace-pre-line break-words sm:text-[25px]">
            <RichText text={text} mentions={repost.mentions} internal={admin} />
          </p>
        ) : (
          <div className="mt-2.5 line-clamp-6 space-y-2 text-[15px] leading-[1.55] text-pretty break-words">
            {text.split(/\n\s*\n+/).map((p, i) => (
              <p key={i} className="whitespace-pre-line">
                <RichText text={p.trim()} mentions={repost.mentions} internal={admin} />
              </p>
            ))}
          </div>
        )
      ) : (
        !image && (
          <button type="button" onClick={() => setOpen(true)} className="mt-2.5 text-left text-[14px] text-muted-foreground hover:text-foreground">
            Open the post
          </button>
        )
      )}
      {image && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={image.url} alt={image.alt ?? ""} loading="lazy" className="mt-3 aspect-[4/5] w-full rounded-(--r-media) bg-muted object-cover" />
      )}
      </div>
      {admin && (
        <div className="-ml-2 mt-2">
          <BoostButton objectUri={repost.object_uri} initialBoosted boostable />
        </div>
      )}
      {open && repost.media.length > 0 && (
        // a reposted photo or video opens in the media viewer, like everything else with media
        <MediaViewer
          items={(() => {
            const video = repost.media.find((m) => m.type === "video");
            return video
              ? [{ url: video.url, type: "video" as const, alt: video.alt, poster: repost.media.find((m) => m.type === "image")?.url }]
              : repost.media.map((m) => ({ url: m.url, type: "image" as const, alt: m.alt }));
          })()}
          author={{ name, handle: author.handle, avatar: author.avatar }}
          time={`reposted ${relative(repost.at, now)}`}
          caption={text || null}
          link={{ href: original, label: "Open original", external: true }}
          onClose={close}
        />
      )}
      {open && repost.media.length === 0 && (
        <OverlayShell label={`Post by ${name}, reposted`} onClose={close}>
          <div className="flex items-center gap-2.5">
            <ActorAvatar src={author.avatar} name={name} handle={author.handle ?? name} size={36} />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              {byline}
              <span className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted-foreground">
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
          {text && (
            <div className="space-y-2 text-[15px] leading-[1.55] text-pretty break-words text-foreground">
              {text.split(/\n\s*\n+/).map((p, i) => (
                <p key={i} className="whitespace-pre-line">
                  <RichText text={p.trim()} mentions={repost.mentions} internal={admin} />
                </p>
              ))}
            </div>
          )}
          <a
            href={original}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1 border-t pt-3 text-[13px] text-muted-foreground hover:text-foreground"
          >
            Open the original <ExternalLink className="size-3.5" />
          </a>
        </OverlayShell>
      )}
    </article>
  );
}
