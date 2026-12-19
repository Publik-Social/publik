"use client";

import { useState } from "react";
import Link from "next/link";
import { ActorAvatar } from "@/components/actor-avatar";
import { FollowButton } from "@/components/follow-button";
import { PhotoCarousel } from "@/components/photo-carousel";
import { MediaLightbox } from "@/components/media-lightbox";
import type { StreamRow } from "@/lib/social";
import type { ExtractedMedia } from "@/lib/threading";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS } from "@/lib/formats";

type DirectRow = StreamRow["item"];

function Media({
  media,
  max = 4,
  onOpen,
}: {
  media: ExtractedMedia[];
  max?: number;
  onOpen?: (index: number) => void;
}) {
  if (media.length === 0) return null;
  return (
    <div className="mt-2 grid gap-2">
      {media.slice(0, max).map((m, i) => (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          key={i}
          src={m.url}
          alt={m.alt ?? ""}
          loading="lazy"
          onClick={() => onOpen?.(i)}
          className="max-h-80 w-auto cursor-zoom-in border object-cover"
        />
      ))}
    </div>
  );
}

function followTarget(item: DirectRow, notFollowed: string[]): string | null {
  return notFollowed.includes(item.actor_uri) ? (item.actor_handle ?? item.actor_uri) : null;
}

/** Actor line: name, handle, follow (when unknown), time — compact, scannable. */
function Meta({ item, now, showFollow }: { item: DirectRow; now: number; showFollow?: string | null }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-none">
      {item.activity_type === "Announce" && (
        <span className="border px-1 text-[10px] leading-4">↻ boosted</span>
      )}
      <span className="font-semibold text-foreground">{item.actor_name ?? item.actor_handle}</span>
      {item.actor_handle && item.actor_handle !== item.actor_name && (
        <span className="text-xs text-muted-foreground">{item.actor_handle}</span>
      )}
      {showFollow != null && <FollowButton handle={showFollow} />}
      <span className="text-muted-foreground">·</span>
      <span className="text-muted-foreground">{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
    </div>
  );
}

function ThreadChip({ label }: { label: string }) {
  return <span className="text-[11px] text-muted-foreground">{label}</span>;
}

/** A single row: avatar + meta + body + media. */
function Row({
  row,
  now,
  admin,
  notFollowed,
  onOpenMedia,
}: {
  row: StreamRow;
  now: number;
  admin?: boolean;
  notFollowed?: string[];
  onOpenMedia: (items: ExtractedMedia[], index: number, item: DirectRow) => void;
}) {
  const item = row.item;
  const media: ExtractedMedia[] = (() => {
    try {
      return item.media_json ? JSON.parse(item.media_json) : [];
    } catch {
      return [];
    }
  })();
  const showFollow = followTarget(item, notFollowed ?? []);
  const isReply = row.depth > 0;

  return (
    <article className="flex gap-3 py-3">
      <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={isReply ? 28 : 40} />
      <div className="min-w-0 flex-1">
        <Meta item={item} now={now} showFollow={showFollow} />
        {row.unknownParent && <ThreadChip label="↳ reply to a post we haven't seen" />}
        {row.replyingToMine && <ThreadChip label="↳ reply to your post" />}
        {isReply && item.in_reply_to && !row.replyingToMine && !row.unknownParent && (
          <ThreadChip label="↳ in a thread" />
        )}
        <div className="mt-1">
          {item.summary && <p className="text-[15px] font-semibold leading-[1.45]">{item.summary}</p>}
          {item.content && (
            <p className={`whitespace-pre-line text-foreground/95 ${isReply ? "text-[14px]" : "text-[15px]"} leading-[1.45]`}>
              {item.content}
            </p>
          )}
        </div>
        {item.kind === "video" ? (
          <div
            className="relative mt-2 aspect-video w-full cursor-zoom-in overflow-hidden border bg-muted"
            onClick={() => media[0] && onOpenMedia(media, 0, item)}
          >
            {media[0] && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={media[0].url} alt={media[0].alt ?? ""} loading="lazy" className="aspect-video w-full object-cover" />
            )}
            <span className="absolute right-1.5 top-1.5 border bg-background/85 px-1.5 text-[10px] leading-4">▶</span>
          </div>
        ) : (
          item.kind === "photo" && media.length > 0 && (
            <div className="mt-2">
              <PhotoCarousel
                media={media.map((m) => ({ path: m.url, alt_text: m.alt ?? "" }))}
                onSelect={(idx) => onOpenMedia(media, idx, item)}
              />
            </div>
          )
        )}
      </div>
    </article>
  );
}

/**
 * A thread group: the parent, then its replies under a connector line —
 * the line runs from the parent avatar down to each reply (Bluesky-style).
 */
function ThreadGroup({
  group,
  now,
  admin,
  notFollowed,
  onOpenMedia,
}: {
  group: StreamRow[];
  now: number;
  admin?: boolean;
  notFollowed?: string[];
  onOpenMedia: (items: ExtractedMedia[], index: number, item: DirectRow) => void;
}) {
  const [parent, ...children] = group;
  const chip = parent.unknownParent
    ? "↳ reply to a post we haven't seen"
    : parent.replyingToMine
      ? "↳ reply to your post"
      : null;

  return (
    <div className="relative">
      {chip && (
        <div className="pb-0 pl-12">
          <ThreadChip label={chip} />
        </div>
      )}
      <Row row={parent} now={now} admin={admin} notFollowed={notFollowed} onOpenMedia={onOpenMedia} />
      {children.length > 0 && (
        <div className="relative ml-[14px] flex flex-col border-l-2 border-muted-foreground/15 pl-4">
          {children.map((child) => (
            <Row key={child.item.id} row={child} now={now} admin={admin} notFollowed={notFollowed} onOpenMedia={onOpenMedia} />
          ))}
        </div>
      )}
    </div>
  );
}

/** The followed-people stream with its own local kind filter (no URL coupling). */
export function Stream({
  rows,
  filter = "all",
  admin = false,
  notFollowed = [],
}: {
  rows: StreamRow[];
  filter?: string;
  admin?: boolean;
  notFollowed?: string[];
}) {
  const now = requestClock();
  const [lightbox, setLightbox] = useState<{
    items: ExtractedMedia[];
    index: number;
    caption: string | null;
    objectUri: string | null;
  } | null>(null);
  const visible = rows.filter((r) => filter === "all" || r.item.kind === filter);

  // group consecutive rows by their thread root so replies hang together
  const groups: StreamRow[][] = [];
  for (const row of visible) {
    const last = groups[groups.length - 1];
    if (last && last[0].rootId === row.rootId) last.push(row);
    else groups.push([row]);
  }

  return (
    <section className="flex flex-col gap-4" aria-label="People you follow">
      <div className="flex flex-wrap items-center gap-1">
        {[{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => (
          <Link
            key={k}
            href={k === "all" ? "?stream=all" : `/?stream=${k}`}
            className={`flex h-9 items-center px-2 text-xs ${filter === k ? "font-semibold text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground"}`}
          >
            {label}
          </Link>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="py-14 text-center text-sm text-muted-foreground">
          Nothing from the people you follow yet.
        </p>
      ) : (
        <div className="divide-y">
          {groups.map((group, gi) => (
            <div key={group[0].rootId + gi} className="py-3 first:pt-0">
              <ThreadGroup
                group={group}
                now={now}
                admin={admin}
                notFollowed={notFollowed}
                onOpenMedia={(items, index, item) =>
                  setLightbox({ items, index, caption: item.content ?? item.summary ?? null, objectUri: item.object_uri ?? null })
                }
              />
            </div>
          ))}
        </div>
      )}
      {lightbox && (
        <MediaLightbox
          items={lightbox.items}
          index={lightbox.index}
          caption={lightbox.caption}
          objectUri={lightbox.objectUri}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  );
}
