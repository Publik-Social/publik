"use client";

import { Fragment, useState } from "react";
import { CheckCircle2, CornerDownRight, Play, Repeat2 } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { FollowButton } from "@/components/follow-button";
import { PhotoCarousel } from "@/components/photo-carousel";
import { MediaLightbox } from "@/components/media-lightbox";
import { VideoThumb } from "@/components/video-thumb";
import { FilterTabs } from "@/components/filter-tabs";
import type { StreamRow } from "@/lib/social";
import type { ExtractedMedia } from "@/lib/threading";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS } from "@/lib/formats";

type DirectRow = StreamRow["item"];

function followTarget(item: DirectRow, notFollowed: string[]): string | null {
  return notFollowed.includes(item.actor_uri) ? (item.actor_handle ?? item.actor_uri) : null;
}

/** Name, else handle, else the actor's server — never a blank author line. */
function displayName(item: DirectRow): string {
  if (item.actor_name) return item.actor_name;
  if (item.actor_handle) return item.actor_handle;
  try {
    return new URL(item.actor_uri).hostname;
  } catch {
    return "Unknown";
  }
}

/** Actor line: name, handle, follow (when unknown), time — compact, scannable. */
function Meta({ item, now, showFollow }: { item: DirectRow; now: number; showFollow?: string | null }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[14px] leading-5">
      <span className="truncate font-semibold text-foreground">{displayName(item)}</span>
      {item.actor_handle && item.actor_handle !== item.actor_name && (
        <span className="truncate text-[13px] text-muted-foreground">{item.actor_handle}</span>
      )}
      <span className="text-muted-foreground/60">·</span>
      <span className="text-[13px] text-muted-foreground">{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
      {showFollow != null && <FollowButton handle={showFollow} />}
    </div>
  );
}

function ThreadChip({ label }: { label: string }) {
  return (
    <span className="mt-0.5 flex items-center gap-1 text-[12px] text-muted-foreground">
      <CornerDownRight className="size-3" strokeWidth={2} />
      {label}
    </span>
  );
}

/** A single row: avatar + meta + body + media. */
function Row({
  row,
  now,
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
    <article className="relative flex gap-3 py-3">
      <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={isReply ? 32 : 42} />
      <div className="min-w-0 flex-1">
        {item.activity_type === "Announce" && (
          <span className="mb-0.5 flex items-center gap-1 text-[12px] font-medium text-muted-foreground">
            <Repeat2 className="size-3.5" strokeWidth={2} />
            boosted
          </span>
        )}
        <Meta item={item} now={now} showFollow={showFollow} />
        {row.unknownParent && <ThreadChip label="reply to a post we haven't seen" />}
        {row.replyingToMine && <ThreadChip label="reply to your post" />}
        {isReply && item.in_reply_to && !row.replyingToMine && !row.unknownParent && <ThreadChip label="in a thread" />}
        <div className="mt-1">
          {item.summary && <p className="text-[15px] font-semibold leading-[1.45]">{item.summary}</p>}
          {item.content && (
            <p className={`whitespace-pre-line break-words text-foreground ${isReply ? "text-[14px]" : "text-[15px]"} leading-[1.5]`}>
              {item.content}
            </p>
          )}
        </div>
        {item.kind === "video" ? (
          <div
            className="group relative mt-2.5 aspect-video w-full cursor-zoom-in overflow-hidden rounded-2xl bg-muted ring-1 ring-border"
            onClick={() => media.length > 0 && onOpenMedia(media, Math.max(0, media.findIndex((m) => m.type === "video")), item)}
          >
            {/* the clip and its preview arrive as separate attachments, in any order — never put the clip in an <img> */}
            <VideoThumb
              src={media.find((m) => m.type === "video")?.url ?? null}
              poster={media.find((m) => m.type === "image")?.url}
              alt={media.find((m) => m.type === "image")?.alt ?? media[0]?.alt}
              className="transition-transform duration-300 group-hover:scale-[1.02]"
            />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                <Play className="ml-0.5 size-5 fill-current" />
              </span>
            </span>
          </div>
        ) : (
          item.kind === "photo" &&
          media.length > 0 && (
            <div className="mt-2.5">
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

  return (
    <div className="relative">
      {children.length > 0 && (
        <span aria-hidden className="absolute top-[58px] bottom-6 left-[20px] w-0.5 rounded-full bg-border" />
      )}
      <Row row={parent} now={now} admin={admin} notFollowed={notFollowed} onOpenMedia={onOpenMedia} />
      {children.length > 0 && (
        <div className="relative ml-[54px] flex flex-col">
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
  followed = [],
  since = null,
  sinceLabel = null,
  toolbar,
}: {
  rows: StreamRow[];
  filter?: string;
  admin?: boolean;
  notFollowed?: string[];
  /** actor URIs she follows — only their posts count as "new" (never thread context) */
  followed?: string[];
  /** ISO start of "new" for this visit (lib/visit); null on the first visit */
  since?: string | null;
  /** server-formatted "2h ago" for since */
  sinceLabel?: string | null;
  /** extra controls on the filter row (the People button) */
  toolbar?: React.ReactNode;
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

  // "new since your last visit": groups with a post from someone she follows after `since`
  const sinceMs = since ? Date.parse(since) : NaN;
  const followedSet = new Set(followed);
  const isNew = (group: StreamRow[]) =>
    Number.isFinite(sinceMs) &&
    group.some((r) => followedSet.has(r.item.actor_uri) && r.item.occurred_at != null && Date.parse(r.item.occurred_at) > sinceMs);
  const newFlags = groups.map(isNew);
  const newCount = newFlags.filter(Boolean).length;
  // the caught-up divider goes before the first old group that follows a new one
  const dividerAt = newCount > 0 ? newFlags.findIndex((n, i) => !n && newFlags.slice(0, i).some(Boolean)) : -1;

  return (
    <section className="flex flex-col gap-3" aria-label="People you follow">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <FilterTabs
            label="Stream filters"
            items={[{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => ({
              href: k === "all" ? "/" : `/?stream=${k}`,
              label,
              active: filter === k,
            }))}
          />
        </div>
        {toolbar}
      </div>
      {Number.isFinite(sinceMs) && visible.length > 0 && (
        <p className="flex items-center gap-2 px-1 text-[13px] text-muted-foreground">
          {newCount > 0 ? (
            <>
              <span className="size-2 rounded-full bg-primary" />
              <span>
                <span className="font-semibold text-foreground">
                  {newCount} new {newCount === 1 ? "post" : "posts"}
                </span>{" "}
                since your last visit{sinceLabel ? ` · ${sinceLabel} ago` : ""}
              </span>
            </>
          ) : (
            <span>No new posts since your last visit{sinceLabel ? ` · ${sinceLabel} ago` : ""}</span>
          )}
        </p>
      )}
      {visible.length === 0 ? (
        <div className="surface px-6 py-14 text-center">
          <p className="text-sm font-medium">Your feed is quiet</p>
          <p className="mt-1 text-sm text-muted-foreground">Nothing from the people you follow yet.</p>
        </div>
      ) : (
        <div className="surface divide-y overflow-hidden">
          {groups.map((group, gi) => (
            <Fragment key={group[0].rootId + gi}>
            {gi === dividerAt && (
              <div className="flex items-center gap-3 bg-muted/40 px-4 py-2.5 text-[13px] text-muted-foreground" role="separator">
                <CheckCircle2 className="size-4 text-primary dark:text-accent-foreground" />
                <span>
                  <span className="font-medium text-foreground">You&rsquo;re all caught up</span> · earlier posts
                </span>
              </div>
            )}
            <div className="px-4 py-1 transition-colors hover:bg-muted/30">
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
            </Fragment>
          ))}
        </div>
      )}
      {visible.length > 0 && (
        <p className="flex items-center justify-center gap-1.5 py-3 text-[13px] text-muted-foreground">
          <CheckCircle2 className="size-4" /> That&rsquo;s everything for now
        </p>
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
