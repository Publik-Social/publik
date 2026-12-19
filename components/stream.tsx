"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { BookOpen, CheckCircle2, MessageCircle, Play, Repeat2 } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { PhotoCarousel } from "@/components/photo-carousel";
import { MediaLightbox } from "@/components/media-lightbox";
import { VideoThumb } from "@/components/video-thumb";
import { LikeButton } from "@/components/like-button";
import { BoostButton } from "@/components/boost-button";
import { PostMoreMenu } from "@/components/post-more-menu";
import { ReplyBox } from "@/components/reply-box";
import { FilterTabs } from "@/components/filter-tabs";
import type { RemoteArticle, StreamRow } from "@/lib/social";
import type { ExtractedMedia } from "@/lib/threading";
import { relative } from "@/lib/relative";
import { TAB_KINDS } from "@/lib/formats";
import { profileHref } from "@/lib/people-href";

type DirectRow = StreamRow["item"];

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
function Meta({ item, now }: { item: DirectRow; now: number }) {
  const href = item.mine ? null : profileHref(item.actor_handle, item.actor_uri);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[14px] leading-5">
      {href ? (
        <Link href={href} className="truncate font-semibold text-foreground hover:underline">
          {displayName(item)}
        </Link>
      ) : (
        <span className="truncate font-semibold text-foreground">{displayName(item)}</span>
      )}
      {item.actor_handle && item.actor_handle !== item.actor_name && (
        <span className="truncate text-[13px] text-muted-foreground">{item.actor_handle}</span>
      )}
      <span className="text-muted-foreground/60">·</span>
      <span className="text-[13px] text-muted-foreground">{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
    </div>
  );
}

/** A single row: avatar + meta + body + media. */
function Row({
  row,
  now,
  liked,
  boosted,
  onOpenMedia,
}: {
  row: StreamRow;
  now: number;
  admin?: boolean;
  liked: Set<string>;
  boosted: Set<string>;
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
  const isReply = row.depth > 0;
  const [replying, setReplying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const objectUri = item.object_uri && /^https?:\/\//.test(item.object_uri) ? item.object_uri : null;

  return (
    <article className="relative flex gap-3 py-3">
      {(() => {
        const avatar = <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={isReply ? 32 : 42} />;
        const href = item.mine ? null : profileHref(item.actor_handle, item.actor_uri);
        return href ? (
          <Link href={href} aria-label={`${displayName(item)}'s profile`} className="h-fit shrink-0 rounded-full">
            {avatar}
          </Link>
        ) : (
          avatar
        );
      })()}
      <div className="min-w-0 flex-1">
        {item.activity_type === "Announce" && (
          <span className="mb-0.5 flex items-center gap-1 text-[12px] font-medium text-muted-foreground">
            <Repeat2 className="size-3.5" strokeWidth={2} />
            boosted
          </span>
        )}
        <Meta item={item} now={now} />
        {item.article ? (
          <RemoteArticleCard
            article={item.article}
            readHref={objectUri ? `/read?uri=${encodeURIComponent(objectUri)}` : null}
            teaser={item.summary ?? item.content}
            image={item.article.image ?? media.find((m) => m.type === "image")?.url ?? null}
          />
        ) : (
          <>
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
          </>
        )}
        {/* a boost's object_uri is the boosted post — that's what gets liked/boosted/answered */}
        {objectUri && item.mine && (
          <div className="-ml-2 mt-1 flex items-center justify-end">
            <PostMoreMenu url={objectUri} openOriginal={false} />
          </div>
        )}
        {objectUri && !item.mine && (
          <div className="-ml-2 mt-1 flex items-center gap-1">
            <button
              type="button"
              aria-label="Reply"
              aria-expanded={replying}
              title="Reply"
              onClick={(e) => {
                e.stopPropagation();
                setReplying((r) => !r);
                setNotice(null);
              }}
              className={`flex h-8 items-center rounded-full px-2 transition-colors ${
                replying ? "text-primary dark:text-accent-foreground" : "text-muted-foreground hover:bg-primary/10 hover:text-primary dark:hover:text-accent-foreground"
              }`}
            >
              <MessageCircle className="size-[18px]" strokeWidth={2} />
            </button>
            <LikeButton objectUri={objectUri} initialLiked={liked.has(objectUri)} />
            <BoostButton
              objectUri={objectUri}
              initialBoosted={boosted.has(objectUri)}
              boostable={item.boostable ?? false}
            />
            <div className="ml-auto">
              <PostMoreMenu url={objectUri} />
            </div>
          </div>
        )}
        {replying && objectUri && (
          <ReplyBox
            objectUri={objectUri}
            handle={item.activity_type === "Announce" ? null : item.actor_handle}
            onDone={({ delivered }) => {
              setReplying(false);
              setNotice(delivered ? null : "Reply saved to your profile, but their server didn't answer. Retry from there.");
            }}
          />
        )}
        {notice && <p className="mt-1.5 text-[12px] font-medium text-destructive">{notice}</p>}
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
  liked,
  boosted,
  onOpenMedia,
}: {
  group: StreamRow[];
  now: number;
  admin?: boolean;
  liked: Set<string>;
  boosted: Set<string>;
  onOpenMedia: (items: ExtractedMedia[], index: number, item: DirectRow) => void;
}) {
  const [parent, ...children] = group;

  return (
    <div className="relative">
      {children.length > 0 && (
        <span aria-hidden className="absolute top-[58px] bottom-6 left-[20px] w-0.5 rounded-full bg-border" />
      )}
      <Row row={parent} now={now} admin={admin} liked={liked} boosted={boosted} onOpenMedia={onOpenMedia} />
      {children.length > 0 && (
        <div className="relative ml-[54px] flex flex-col">
          {children.map((child) => (
            <Row key={child.item.id} row={child} now={now} admin={admin} liked={liked} boosted={boosted} onOpenMedia={onOpenMedia} />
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
  liked = [],
  boosted = [],
  followed = [],
  since = null,
  sinceLabel = null,
  toolbar,
  now,
  filterBase = "/",
  label = "People you follow",
  empty = { title: "Your feed is quiet", text: "Nothing from the people you follow yet." },
}: {
  rows: StreamRow[];
  filter?: string;
  admin?: boolean;
  /** object URIs she has liked */
  liked?: string[];
  /** object URIs she has boosted */
  boosted?: string[];
  /** actor URIs she follows — only their posts count as "new" (never thread context) */
  followed?: string[];
  /** ISO start of "new" for this visit (lib/visit); null on the first visit */
  since?: string | null;
  /** server-formatted "2h ago" for since */
  sinceLabel?: string | null;
  /** extra controls on the filter row (the People button) */
  toolbar?: React.ReactNode;
  /** the server's request time: SSR and hydration must format "7m" alike */
  now: number;
  /** the page the filter tabs link to, as `${filterBase}?stream=<kind>` */
  filterBase?: string;
  label?: string;
  empty?: { title: string; text: string };
}) {
  const [lightbox, setLightbox] = useState<{
    items: ExtractedMedia[];
    index: number;
    caption: string | null;
    objectUri: string | null;
  } | null>(null);
  const likedSet = new Set(liked);
  const boostedSet = new Set(boosted);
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
    <section className="flex flex-col gap-3" aria-label={label}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <FilterTabs
            label="Stream filters"
            items={[{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => ({
              href: k === "all" ? filterBase : `${filterBase}?stream=${k}`,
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
          <p className="text-sm font-medium">{empty.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{empty.text}</p>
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
                liked={likedSet}
                boosted={boostedSet}
                onOpenMedia={(items, index, item) =>
                  setLightbox({ items, index, caption: item.content ?? item.summary ?? null, objectUri: item.object_uri ?? null })
                }
              />
            </div>
            </Fragment>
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

/** Someone's article in the feed: opens in Publik's reader (/read), or on their site when we can't. */
function RemoteArticleCard({
  article,
  readHref,
  teaser,
  image,
}: {
  article: RemoteArticle;
  readHref: string | null;
  teaser: string | null;
  image: string | null;
}) {
  const host = (() => {
    try {
      return new URL(article.url).host;
    } catch {
      return null;
    }
  })();
  const className = "group mt-2 block overflow-hidden rounded-2xl ring-1 ring-border transition-colors hover:bg-muted/40";
  const body = (
    <>
      {image && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={image} alt="" loading="lazy" className="aspect-[2/1] w-full bg-muted object-cover" />
      )}
      <span className="block px-4 py-3.5">
        <span className="line-clamp-2 block text-[18px] font-bold leading-snug tracking-tight text-foreground">{article.title}</span>
        {teaser && <span className="mt-1 line-clamp-3 block text-[14px] leading-[1.5] text-muted-foreground">{teaser}</span>}
        <span className="mt-2.5 flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
          <BookOpen className="size-3.5" />
          {host}
          <span className="ml-auto font-semibold text-primary group-hover:underline dark:text-accent-foreground">
            {readHref ? "Read article" : "Read article ↗"}
          </span>
        </span>
      </span>
    </>
  );
  return readHref ? (
    <Link href={readHref} className={className}>
      {body}
    </Link>
  ) : (
    <a href={article.url} target="_blank" rel="noopener noreferrer" className={className}>
      {body}
    </a>
  );
}
