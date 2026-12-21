"use client";

import { createContext, Fragment, useContext, useState, useTransition } from "react";
import Link from "next/link";
import { Ban, Play, UserMinus, UserPlus, VolumeX } from "lucide-react";
import { ReplyMark, RepostMark } from "@/components/icons";
import { ActorAvatar } from "@/components/actor-avatar";
import { PhotoCarousel } from "@/components/photo-carousel";
import { MediaViewer } from "@/components/media-viewer";
import { VideoThumb } from "@/components/video-thumb";
import { LikeButton } from "@/components/like-button";
import { BoostButton } from "@/components/boost-button";
import { PostMoreMenu, type MenuItem } from "@/components/post-more-menu";
import { muteAction, toggleFollowAction, unmuteAction } from "@/app/actions";
import { ReplyBox } from "@/components/reply-box";
import { FilterTabs } from "@/components/filter-tabs";
import { RichText } from "@/components/rich-text";
import { VideoEmbed } from "@/components/video-embed";
import { findVideoLink } from "@/lib/video-links";
import { SensitiveFold } from "@/components/sensitive-fold";
import type { RemoteArticle, StreamRow } from "@/lib/social";
import { splitTrailingHashtags } from "@/lib/hashtags";
import type { ExtractedMedia } from "@/lib/threading";
import { relative } from "@/lib/relative";
import { TAB_KINDS } from "@/lib/formats";
import { profileHref } from "@/lib/people-href";
import { isShortNote, SHORT_NOTE_CLASS, NOTE_CLASS } from "@/lib/short-note";

type DirectRow = StreamRow["item"];

type FollowState = "none" | "pending" | "accepted";
type Hidden = { kind: "mute" | "block"; name: string; at: string };

/**
 * Who she follows and who she muted, shared by every row: following
 * someone from one post shows them as followed on all their posts, and
 * muting hides all of them at once (with an undo line where she did it).
 */
const People = createContext<{
  enabled: boolean;
  stateOf: (uri: string) => FollowState;
  setState: (uri: string, state: FollowState) => void;
  hidden: Map<string, Hidden>;
  hide: (uri: string, h: Hidden) => void;
  unhide: (uri: string) => void;
}>({ enabled: false, stateOf: () => "none", setState: () => {}, hidden: new Map(), hide: () => {}, unhide: () => {} });

/** "Lea" from "Lea Andersson": menu items stay short */
function firstName(item: DirectRow): string {
  const n = displayName(item);
  return n.startsWith("@") ? n : (n.split(/\s+/)[0] ?? n);
}

/** The small Follow next to the name of someone she doesn't follow. */
function FollowChip({ item }: { item: DirectRow }) {
  const people = useContext(People);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const state = people.stateOf(item.actor_uri);
  if (!people.enabled || item.mine || !/^https?:\/\//.test(item.actor_uri)) return null;
  // once followed the chip goes; "Requested" stays until they accept
  if (state === "accepted") return null;
  return (
    <button
      type="button"
      disabled={pending || state === "pending"}
      title={failed ? "Couldn\u2019t reach their server. Try again." : state === "pending" ? "Waiting for them to accept" : `Follow ${displayName(item)}`}
      onClick={(e) => {
        e.stopPropagation();
        setFailed(false);
        startTransition(async () => {
          const r = await toggleFollowAction(item.actor_uri, true).catch(() => ({ ok: false, state: "none" as const }));
          if (r.ok) people.setState(item.actor_uri, r.state);
          else setFailed(true);
        });
      }}
      className={`shrink-0 self-center rounded-full px-2 py-px text-[12px] leading-[18px] font-medium transition-colors ${
        failed
          ? "bg-destructive/10 text-destructive"
          : state === "pending"
            ? "bg-muted text-muted-foreground"
            : "bg-muted text-foreground hover:bg-foreground hover:text-background"
      }`}
    >
      {pending ? "\u2026" : failed ? "Retry" : state === "pending" ? "Requested" : "Follow"}
    </button>
  );
}

/** Name, else handle, else the actor's server — never a blank author line. */
function displayName(item: DirectRow): string {
  // custom emoji arrive as :shortcode: text; without their images they are noise
  const name = item.actor_name?.replace(/:[\w-]+:/g, "").replace(/\s+/g, " ").trim();
  if (name) return name;
  if (item.actor_handle) return item.actor_handle;
  try {
    return new URL(item.actor_uri).hostname;
  } catch {
    return "Unknown";
  }
}

/**
 * Who the row is by. A repost's row belongs to the reposter, but the post
 * is someone else's: show its writer, and the reposter in the context line.
 */
function authorOf(item: DirectRow): DirectRow {
  const o = item.origin;
  if (item.activity_type !== "Announce" || !o) return item;
  return { ...item, actor_uri: o.uri, actor_name: o.name, actor_handle: o.handle, actor_avatar: o.avatar };
}

/**
 * "Lea reposted", "Lea and Sam reposted", "Lea and 2 others reposted":
 * a post reposted by several people she follows is one card, not one each.
 */
function repostLine(item: DirectRow): string | null {
  const names = (item.reposters ?? []).map((p) => displayName({ ...item, actor_uri: p.uri, actor_name: p.name, actor_handle: p.handle }));
  if (names.length === 0) return item.activity_type === "Announce" ? displayName(item) : null;
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${names.length - 1} others`;
}

/** "mirah.se" from "@mira@mirah.se": the address reads as a place, not a handle */
function domainOf(handle: string | null): string | null {
  return handle ? (handle.split("@").filter(Boolean).pop() ?? null) : null;
}

/** Actor line: name, handle, time on the right — compact, scannable. */
function Meta({ item, now, fresh = false }: { item: DirectRow; now: number; fresh?: boolean }) {
  const href = item.mine ? null : profileHref(item.actor_handle, item.actor_uri);
  return (
    <div className="flex min-w-0 items-baseline gap-2 leading-5">
      {href ? (
        <Link href={href} className="max-w-[60%] shrink-0 truncate text-[15px] font-semibold text-foreground hover:underline">
          {displayName(item)}
        </Link>
      ) : (
        <span className="max-w-[60%] shrink-0 truncate text-[15px] font-semibold text-foreground">{displayName(item)}</span>
      )}
      {item.actor_handle && (
        <span className="min-w-0 truncate text-[13.5px] text-muted-foreground" title={item.actor_handle}>
          {domainOf(item.actor_handle)}
        </span>
      )}
      <FollowChip item={item} />
      <span className="ml-auto flex shrink-0 items-center gap-1.5 pl-2 text-[13.5px] whitespace-nowrap text-muted-foreground">
        {fresh && <span aria-label="New since your last visit" className="size-1.5 rounded-full bg-highlight" />}
        {item.occurred_at ? relative(item.occurred_at, now) : ""}
      </span>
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
  replyTo = null,
  followsAbove = false,
  inThread = { above: false, below: false },
  fresh = false,
  context = false,
}: {
  row: StreamRow;
  now: number;
  /** who this reply answers, when that post is in the stream */
  replyTo?: string | null;
  /** directly under the post it answers: the inset rule says so, no context line */
  followsAbove?: boolean;
  /** thread neighbours sit closer than separate posts */
  inThread?: { above: boolean; below: boolean };
  /** new since her last visit (the dot by the time) */
  fresh?: boolean;
  /** an original by someone she doesn't follow, shown only as context: cut to three lines */
  context?: boolean;
  admin?: boolean;
  liked: Set<string>;
  boosted: Set<string>;
  onOpenMedia: (items: ExtractedMedia[], index: number, item: DirectRow) => void;
}) {
  const reposter = repostLine(row.item);
  const item = authorOf(row.item);
  const media: ExtractedMedia[] = (() => {
    try {
      return item.media_json ? JSON.parse(item.media_json) : [];
    } catch {
      return [];
    }
  })();
  // a reply's leading @mentions become the context line, as the mock's "X reposted"
  const { mentions, rest: written } = item.in_reply_to ? splitLeadingMentions(item.content) : { mentions: [], rest: item.content };
  // the hashtag pile a post ends with becomes one quiet line under it
  const { text, tags } = written ? splitTrailingHashtags(written) : { text: written, tags: [] as string[] };
  const answering = followsAbove ? null : (replyTo ?? (mentions[0] ? mentions[0].replace(/^@/, "").split("@")[0] : null));
  const [replying, setReplying] = useState(false);
  const [more, setMore] = useState(false);
  const clamp = context && !more && (text?.length ?? 0) > 180;
  const [notice, setNotice] = useState<string | null>(null);
  const objectUri = item.object_uri && /^https?:\/\//.test(item.object_uri) ? item.object_uri : null;
  // a YouTube/Vimeo/PeerTube link in a post without its own media plays in place
  const videoLink = media.length === 0 && item.kind !== "video" ? findVideoLink(text) : null;
  const people = useContext(People);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [busy, startBusy] = useTransition();
  const hidden = people.hidden.get(item.actor_uri);
  const who = { handle: item.actor_handle, name: item.actor_name, avatar: item.actor_avatar };

  if (hidden) {
    // every post of theirs goes; the one she acted on keeps an undo line
    if (hidden.at !== row.item.id) return null;
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-4 pl-[54px] text-[13.5px] text-muted-foreground">
        <span>
          {hidden.kind === "block"
            ? `You blocked ${hidden.name}. They can\u2019t follow you, and nothing more from them reaches you.`
            : `You muted ${hidden.name}. Their posts are hidden, and they aren\u2019t told.`}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            startBusy(async () => {
              const r = await unmuteAction(item.actor_uri).catch(() => ({ ok: false }));
              if (r.ok) people.unhide(item.actor_uri);
            })
          }
          className="font-medium text-foreground hover:underline"
        >
          {busy ? "\u2026" : "Undo"}
        </button>
      </div>
    );
  }

  const hideAs = (kind: "mute" | "block") =>
    startBusy(async () => {
      const r = await muteAction(item.actor_uri, kind, who).catch(() => ({ ok: false }));
      if (r.ok) {
        setConfirmBlock(false);
        if (kind === "block") people.setState(item.actor_uri, "none");
        people.hide(item.actor_uri, { kind, name: displayName(item), at: row.item.id });
      } else setNotice("Something went wrong. Try again.");
    });
  const followState = people.stateOf(item.actor_uri);
  const personItems: MenuItem[] =
    people.enabled && !item.mine && /^https?:\/\//.test(item.actor_uri)
      ? [
          followState === "none"
            ? {
                label: `Follow ${firstName(item)}`,
                icon: UserPlus,
                onSelect: () =>
                  startBusy(async () => {
                    const r = await toggleFollowAction(item.actor_uri, true).catch(() => ({ ok: false, state: "none" as const }));
                    if (r.ok) people.setState(item.actor_uri, r.state);
                    else setNotice("Couldn\u2019t reach their server. Try again.");
                  }),
              }
            : {
                label: followState === "pending" ? "Cancel follow request" : `Unfollow ${firstName(item)}`,
                icon: UserMinus,
                onSelect: () =>
                  startBusy(async () => {
                    const r = await toggleFollowAction(item.actor_uri, false).catch(() => ({ ok: false, state: followState }));
                    if (r.ok) people.setState(item.actor_uri, "none");
                  }),
              },
          { label: `Mute ${firstName(item)}`, icon: VolumeX, onSelect: () => hideAs("mute") },
          { label: `Block ${firstName(item)}`, icon: Ban, onSelect: () => setConfirmBlock(true), destructive: true },
        ]
      : [];

  return (
    <article className={`relative flex flex-wrap gap-x-3.5 ${inThread.above ? "pt-4" : "pt-5"} ${inThread.below ? "pb-4" : "pb-5"}`}>
      {reposter ? (
        <span className="mb-1.5 flex w-full items-center gap-1.5 pl-[54px] text-[13px] text-muted-foreground">
          <RepostMark className="size-3.5" strokeWidth={1.6} />
          <span className="truncate">{reposter} reposted</span>
        </span>
      ) : (
        (answering || (inThread.above && item.in_reply_to && !followsAbove)) && (
          <span className="mb-1.5 flex w-full items-center gap-1.5 pl-[54px] text-[13px] text-muted-foreground">
            <ReplyMark className="size-3.5" strokeWidth={1.6} />
            <span className="truncate">
              {answering ? `Replying to ${answering}` : "Replying in this thread"}
              {mentions.length > 1 && ` and ${mentions.length - 1} ${mentions.length === 2 ? "other" : "others"}`}
            </span>
          </span>
        )
      )}
      {(() => {
        const avatar = <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={40} />;
        const href = item.mine ? null : profileHref(item.actor_handle, item.actor_uri);
        return href ? (
          <Link href={href} aria-label={`${displayName(item)}'s profile`} className="h-fit shrink-0" style={{ borderRadius: "var(--av-r)" }}>
            {avatar}
          </Link>
        ) : (
          avatar
        );
      })()}
      <div className="min-w-0 flex-1">
        <Meta item={item} now={now} fresh={fresh} />
        {(() => {
          const content = item.article ? (
          <RemoteArticleCard
            article={item.article}
            readHref={objectUri ? `/read?uri=${encodeURIComponent(objectUri)}` : null}
            teaser={item.summary ?? item.content}
            image={item.article.image ?? media.find((m) => m.type === "image")?.url ?? null}
          />
        ) : (
          <>
          <div className="mt-1">
            {item.summary && !item.warning && <p className="text-[15.5px] font-semibold leading-[1.45]">{item.summary}</p>}
            {text &&
              (!item.summary && media.length === 0 && item.kind === "note" && isShortNote(text) && !/https?:\/\//.test(text) ? (
                <p className={`mt-1.5 whitespace-pre-line break-words text-foreground ${SHORT_NOTE_CLASS}`}><RichText text={text} mentions={item.mentions} /></p>
              ) : (
                <>
                <div className={`space-y-2 break-words text-pretty text-foreground ${NOTE_CLASS} ${clamp ? "line-clamp-3" : ""}`}>
                  {(clamp ? [paragraphs(text).join(" ")] : paragraphs(text)).map((p, i) => (
                    <p key={i} className="whitespace-pre-line">
                      <RichText text={p} mentions={item.mentions} />
                    </p>
                  ))}
                </div>
                {clamp && (
                  <button type="button" onClick={() => setMore(true)} className="mt-1 text-[13.5px] font-medium text-muted-foreground hover:text-highlight">
                    Show more
                  </button>
                )}
                </>
              ))}
          </div>
          {tags.length > 0 && <TagLine tags={tags} />}
          {videoLink && <VideoEmbed video={videoLink} className="mt-3" />}
          {item.kind === "video" ? (
            <div
              className="group relative mt-3 aspect-video w-full cursor-zoom-in overflow-hidden rounded-(--r-media) bg-muted"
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
              <div className="mt-3">
                <PhotoCarousel
                  media={media.map((m) => ({ path: m.url, alt_text: m.alt ?? "" }))}
                  onSelect={(idx) => onOpenMedia(media, idx, item)}
                />
              </div>
            )
          )}
          </>
        );
          return item.warning ? <SensitiveFold warning={item.warning}>{content}</SensitiveFold> : content;
        })()}
        {/* a boost's object_uri is the boosted post — that's what gets liked/boosted/answered */}
        {objectUri && item.mine && (
          <div className="-ml-2 mt-1 flex items-center justify-end">
            <PostMoreMenu url={objectUri} openOriginal={false} />
          </div>
        )}
        {objectUri && !item.mine && (
          <div className="-ml-2 mt-2 flex items-center gap-3">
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
              className={`flex h-8 items-center rounded-lg px-2 transition-colors ${
                replying ? "text-highlight" : "text-muted-foreground hover:bg-tile hover:text-highlight"
              }`}
            >
              <ReplyMark className="size-[18px]" strokeWidth={1.5} />
              {(item.replies ?? 0) > 0 && <span className="ml-1.5 text-[13.5px] tabular-nums">{item.replies}</span>}
            </button>
            <BoostButton
              objectUri={objectUri}
              initialBoosted={boosted.has(objectUri)}
              boostable={item.boostable ?? false}
              count={item.shares ?? null}
            />
            <LikeButton objectUri={objectUri} initialLiked={liked.has(objectUri)} count={item.likes ?? null} />
            <div className="ml-auto">
              <PostMoreMenu url={objectUri} items={personItems} />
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
        {confirmBlock && (
          <div className="mt-2 rounded-xl bg-destructive/[0.07] p-3 text-[13.5px]">
            <p className="text-foreground">
              Block {displayName(item)}? You stop following each other, their server is told, and nothing more from them
              reaches you. You can unblock them in Settings.
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => hideAs("block")}
                className="rounded-lg bg-destructive px-3 py-1.5 text-[13px] font-medium text-white hover:bg-destructive/90"
              >
                {busy ? "Blocking\u2026" : "Block"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmBlock(false)}
                className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-foreground hover:bg-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {notice && <p className="mt-1.5 text-[13px] font-medium text-destructive">{notice}</p>}
      </div>
    </article>
  );
}

/** Threads this long fold to their first post, "N more replies", and the reply that matters (see focus). */
const FOLD_AT = 4;

/**
 * A thread group in the mock's row style: every post keeps its 40px
 * avatar and type, replies sit one step in (under the first post's text
 * column, one level only), the hairlines inside a thread are inset to
 * match, and threads are parted by full-width rules. So a
 * conversation reads as one block without a connector line. A reply
 * directly under the post it answers needs no "Replying to" line. Long
 * threads fold until opened.
 */
function ThreadGroup({
  group,
  now,
  admin,
  liked,
  boosted,
  onOpenMedia,
  isFollowed,
  isFresh,
}: {
  /** whether she follows this actor (the reason a thread is in her feed) */
  isFollowed: (actorUri: string) => boolean;
  /** posted by someone she follows since her last visit */
  isFresh: (row: StreamRow) => boolean;
  group: StreamRow[];
  now: number;
  admin?: boolean;
  liked: Set<string>;
  boosted: Set<string>;
  onOpenMedia: (items: ExtractedMedia[], index: number, item: DirectRow) => void;
}) {
  const [open, setOpen] = useState(false);
  const nameOf = new Map(group.map((r) => [r.item.object_uri, displayName(authorOf(r.item))]));
  // the reply that put this thread in her feed, as X does: the newest one by
  // someone she follows; else the last one
  const replies = group.slice(1);
  const focus =
    [...replies]
      .filter((r) => isFollowed(r.item.actor_uri))
      .sort((a, b) => (b.item.occurred_at ?? "").localeCompare(a.item.occurred_at ?? ""))[0] ?? replies[replies.length - 1];
  const folded = !open && group.length >= FOLD_AT;
  const shown = folded ? [group[0], focus] : group;
  // an original by someone she doesn't follow is there for context only
  const rootIsContext = replies.length > 0 && !isFollowed(group[0].item.actor_uri) && replies.some((r) => isFollowed(r.item.actor_uri));
  const hidden = group.length - shown.length;
  // replies sit one step in, under the first post's text column (less on phones)
  const indent = "pl-7 sm:pl-[54px]";
  const inset = <div aria-hidden className="ml-7 border-t sm:ml-[54px]" />;
  return (
    <div>
      {shown.map((row, i) => {
        const prev = shown[i - 1];
        // across the fold the parent is no longer visibly "right above"
        const follows = !(folded && i === 1) && Boolean(prev && row.item.in_reply_to && prev.item.object_uri === row.item.in_reply_to);
        return (
          <Fragment key={row.item.id}>
            {i > 0 && inset}
            {folded && i === 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="flex w-full items-center gap-1.5 py-2 pl-7 sm:pl-[54px] text-left text-[13.5px] text-muted-foreground transition-colors hover:text-highlight"
                >
                  <ReplyMark className="size-3.5" strokeWidth={1.6} />
                  {hidden === 1 ? "1 more reply" : `${hidden} more replies`}
                </button>
                {inset}
              </>
            )}
            <div className={i > 0 ? indent : undefined}>
            <Row
              row={row}
              now={now}
              admin={admin}
              liked={liked}
              boosted={boosted}
              onOpenMedia={onOpenMedia}
              replyTo={row.item.in_reply_to ? (nameOf.get(row.item.in_reply_to) ?? null) : null}
              followsAbove={follows}
              fresh={row === focus ? isFresh(row) : i === 0 && isFresh(row)}
              context={i === 0 && rootIsContext}
              inThread={{ above: i > 0, below: i < shown.length - 1 }}
            />
            </div>
          </Fragment>
        );
      })}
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
  requested = [],
  peopleActions = false,
  since = null,
  sinceLabel = null,
  toolbar,
  now,
  filterBase = "/",
  label = "People you follow",
  empty = { title: "Nothing new yet", text: "Nothing from the people you follow yet." },
  showFilters = true,
  endline = null,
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
  /** actor URIs she asked to follow, still waiting */
  requested?: string[];
  /** Follow chips by names, and Follow / Unfollow / Mute / Block in the ⋯ menu (her own feed) */
  peopleActions?: boolean;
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
  /** the format tabs and the since-your-visit line (the home Following column shows neither: its head carries "9 new") */
  showFilters?: boolean;
  /** closes the list, e.g. "You're up to date. Go read something long." */
  endline?: { title: string; text: string } | null;
}) {
  const [lightbox, setLightbox] = useState<{
    items: ExtractedMedia[];
    index: number;
    item: DirectRow;
  } | null>(null);
  const likedSet = new Set(liked);
  const boostedSet = new Set(boosted);
  const [states, setStates] = useState<Map<string, FollowState>>(
    () => new Map<string, FollowState>([...requested.map((u) => [u, "pending"] as const), ...followed.map((u) => [u, "accepted"] as const)]),
  );
  const [hiddenPeople, setHiddenPeople] = useState<Map<string, Hidden>>(() => new Map());
  const peopleValue = {
    enabled: peopleActions,
    stateOf: (uri: string) => states.get(uri) ?? "none",
    setState: (uri: string, state: FollowState) => setStates((m) => new Map(m).set(uri, state)),
    hidden: hiddenPeople,
    hide: (uri: string, h: Hidden) => setHiddenPeople((m) => new Map(m).set(uri, h)),
    unhide: (uri: string) =>
      setHiddenPeople((m) => {
        const next = new Map(m);
        next.delete(uri);
        return next;
      }),
  };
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
    <People.Provider value={peopleValue}>
    <section className="flex flex-col gap-3" aria-label={label}>
      {showFilters && (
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
      )}
      {showFilters && Number.isFinite(sinceMs) && visible.length > 0 && (
        <p className="flex items-center gap-2 px-1 text-[13.5px] text-muted-foreground">
          {newCount > 0 ? (
            <>
              <span className="size-1.5 rounded-full bg-highlight" />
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
        <div className="border-b px-6 py-14 text-center">
          <p className="font-serif text-[22px] tracking-[-0.015em]">{empty.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{empty.text}</p>
        </div>
      ) : (
        <div className={`divide-y border-b ${showFilters ? "-mt-3" : "-mt-1"}`}>
          {groups.map((group, gi) => (
            <Fragment key={group[0].rootId + gi}>
            {gi === dividerAt && (
              <div className="py-3 text-center font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase" role="separator">
                You&rsquo;re up to date · earlier posts
              </div>
            )}
            <div>
              <ThreadGroup
                isFollowed={(uri) => followedSet.has(uri)}
                isFresh={(r) =>
                  Number.isFinite(sinceMs) &&
                  followedSet.has(r.item.actor_uri) &&
                  r.item.occurred_at != null &&
                  Date.parse(r.item.occurred_at) > sinceMs
                }
                group={group}
                now={now}
                admin={admin}
                liked={likedSet}
                boosted={boostedSet}
                onOpenMedia={(items, index, item) =>
                  setLightbox({ items, index, item })
                }
              />
            </div>
            </Fragment>
          ))}
        </div>
      )}
      {endline && visible.length > 0 && (
        <div className="pt-7 pb-2 text-center">
          <p className="font-serif text-[23px] text-ink-2 italic">{endline.title}</p>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">{endline.text}</p>
        </div>
      )}
      {lightbox && (
        <LightboxFor lightbox={lightbox} now={now} onClose={() => setLightbox(null)} />
      )}
    </section>
    </People.Provider>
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
  const className = "group mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-t pt-3.5";
  const body = (
    <>
      <span className="min-w-0">
        <span className="block font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">
          Essay{host ? ` · ${host}` : ""}
        </span>
        <span className="mt-1.5 line-clamp-3 block font-serif text-[25px] leading-[1.06] tracking-[-0.02em] text-balance text-foreground group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
          {article.title}
          {!readHref && <span className="text-muted-foreground"> ↗</span>}
        </span>
        {teaser && (
          <span className="mt-1.5 line-clamp-3 block font-serif text-[14.5px] leading-[1.45] text-muted-foreground italic">{teaser}</span>
        )}
      </span>
      {image && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={image} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} className="h-full min-h-[96px] w-[92px] self-stretch rounded-[10px] bg-muted object-cover" />
      )}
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

/** A post's closing hashtags, quiet and small: the first few, then "+N" to show the rest. */
function TagLine({ tags }: { tags: string[] }) {
  const [all, setAll] = useState(false);
  const SHOWN = 3;
  const shown = all ? tags : tags.slice(0, SHOWN);
  return (
    <p className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[13px] leading-5 text-muted-foreground">
      {shown.map((t) => (
        <span key={t} className="break-all">{t}</span>
      ))}
      {!all && tags.length > SHOWN && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAll(true);
          }}
          aria-label={`Show ${tags.length - SHOWN} more hashtags`}
          className="font-medium hover:text-highlight"
        >
          +{tags.length - SHOWN}
        </button>
      )}
    </p>
  );
}

/** Remote posts arrive as paragraphs separated by blank lines; set them as tight paragraphs instead of gaps. */
function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** "@a@x.social @b hello" → mentions ["@a@x.social", "@b"], rest "hello" (replies only). */
function splitLeadingMentions(text: string | null): { mentions: string[]; rest: string | null } {
  if (!text) return { mentions: [], rest: text };
  const lead = /^(?:\s*@[\w.-]+(?:@[\w.-]+)?[\s,]*)+/.exec(text)?.[0] ?? "";
  if (!lead) return { mentions: [], rest: text };
  const rest = text.slice(lead.length).trim();
  // a reply that is only mentions keeps them, or it would be blank
  if (!rest) return { mentions: [], rest: text };
  return { mentions: lead.match(/@[\w.-]+(?:@[\w.-]+)?/g) ?? [], rest };
}


/** A feed post's media in the viewer: its writer (the original author for a repost), the caption, the original. */
function LightboxFor({
  lightbox: { items, index, item },
  now,
  onClose,
}: {
  lightbox: { items: ExtractedMedia[]; index: number; item: DirectRow };
  now: number;
  onClose: () => void;
}) {
  const by = authorOf(item);
  const uri = item.object_uri;
  // the clip and its preview arrive as separate attachments: the preview is the poster, not a slide
  const video = items.find((m) => m.type === "video");
  const slides = video ? [{ url: video.url, type: "video" as const, alt: video.alt, poster: items.find((m) => m.type === "image")?.url }] : items;
  return (
    <MediaViewer
      items={slides}
      index={video ? 0 : index}
      author={{ name: displayName(by), handle: by.actor_handle, avatar: by.actor_avatar }}
      time={item.occurred_at ? relative(item.occurred_at, now) : null}
      caption={item.content ?? item.summary ?? null}
      link={uri && /^https?:\/\//.test(uri) ? { href: uri, label: "Open original", external: true } : null}
      onClose={onClose}
    />
  );
}
