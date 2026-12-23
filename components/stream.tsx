"use client";

import { createContext, Fragment, useContext, useState, useTransition } from "react";
import Link from "next/link";
import { Ban, EyeOff, Layers, Lock, Pin, Play, Trash2, UserMinus, UserPlus, Users, VolumeX } from "lucide-react";
import { ReplyMark, RepostMark } from "@/components/icons";
import { ActorAvatar } from "@/components/actor-avatar";
import { PhotoCarousel } from "@/components/photo-carousel";
import { MediaViewer } from "@/components/media-viewer";
import { VideoThumb } from "@/components/video-thumb";
import { LikeButton } from "@/components/like-button";
import { BoostButton } from "@/components/boost-button";
import { PostMoreMenu, type MenuItem } from "@/components/post-more-menu";
import { deleteOwnPostAction, muteAction, toggleFollowAction, unmuteAction } from "@/app/actions";
import { ReplyBox } from "@/components/reply-box";
import { FilterTabs } from "@/components/filter-tabs";
import { AudioAttachment } from "@/components/audio-attachment";
import { episodeKicker, EpisodePost } from "@/components/episode-post";
import { plainTrack, remoteEpisode } from "@/lib/episode-remote";
import { RichText } from "@/components/rich-text";
import { VideoEmbed } from "@/components/video-embed";
import { tabOf, videoFrame } from "@/lib/media-shape";
import { ReelMark } from "@/components/reel-grid";
import { ReelPlayer, type Reel } from "@/components/reel-player";
import { findVideoLink } from "@/lib/video-links";
import { ArchiveColumns } from "@/components/archive-columns";
import { TagLine } from "@/components/tag-line";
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
  // the server shows beside the name, so the handle's own part is enough: "@mo"
  if (item.actor_handle) return item.actor_handle.split("@").filter(Boolean).length > 1 ? `@${item.actor_handle.split("@").filter(Boolean)[0]}` : item.actor_handle;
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

/** Set for a Publik person's page: posts stand in columns like their own site, without avatar or name on each. */
const AsPage = createContext(false);

/** A group she's in, as the feed shows it. */
export type FeedGroup = { actorUri: string; name: string | null; handle: string; private: boolean };
/** The groups she's in, by actor address: their posts carry "In Alpha testers". */
const Groups = createContext<Map<string, FeedGroup>>(new Map());
/** The group a whole thread is in (its first post came through it), for its replies' reply box. */
const ThreadVia = createContext<FeedGroup | null>(null);

/** The group that passed this row on: it boosted it, or (members-only) sent it as its own copy. */
function groupOfRow(item: DirectRow, groups: Map<string, FeedGroup>): FeedGroup | null {
  if (groups.size === 0) return null;
  const direct = groups.get(item.actor_uri);
  if (direct && (item.activity_type === "Announce" || item.activity_type === "Create")) return direct;
  for (const p of item.reposters ?? []) {
    const g = groups.get(p.uri);
    if (g) return g;
  }
  return null;
}

/**
 * A members-only group's copy starts "Lea wrote:" (federation/groups.ts
 * buildCopyNote): show Lea as the writer, and the post without that line.
 */
function unwrapCopy(item: DirectRow, group: FeedGroup | null): DirectRow | null {
  if (!group?.private || item.activity_type !== "Create" || item.actor_uri !== group.actorUri) return null;
  const m = /^(.{1,80}?) wrote:\s*\n+/.exec(item.content ?? "");
  if (!m) return null;
  return { ...item, actor_name: m[1], actor_handle: null, actor_avatar: null, content: (item.content ?? "").slice(m[0].length) };
}

const groupName = (g: FeedGroup) => g.name || g.handle;

/** On a group's own page (opened inside her Publik) its posts need no "In …" line: you're there. */
const GroupPage = createContext<FeedGroup | null>(null);
/** her own posts that came back to her (a group passing them on): post URL → post id, for Delete in the ⋯ menu */
const OwnPosts = createContext<Record<string, string>>({});

/**
 * A post written for a group starts with the group's address ("@testers
 * Testing…"): that's how it reached the group, not something to read. Take
 * it off the front wherever the group is already said.
 */
function withoutGroupMention(item: DirectRow, groups: (FeedGroup | null)[]): DirectRow {
  const text = item.content;
  const users = new Set(groups.flatMap((g) => (g ? [g.handle.replace(/^@/, "").split("@")[0].toLowerCase()] : [])).filter(Boolean));
  if (!text || users.size === 0) return item;
  // the run of @mentions the text starts with, minus the group's own
  const lead = /^(\s*@[\w.-]+(?:@[\w.:-]+)?[\s,]*)+/.exec(text)?.[0] ?? "";
  if (!lead) return item;
  const kept = lead.split(/[\s,]+/).filter((m) => m && !users.has(m.replace(/^@/, "").split("@")[0].toLowerCase()));
  const rest = text.slice(lead.length);
  const out = kept.length > 0 ? `${kept.join(" ")} ${rest}` : rest;
  return out === text ? item : { ...item, content: out };
}

/** The archive's line over a post (components/archive-item): the kind and the time, then whose post it is when reposted. */
function PageMeta({ item, reposted, now }: { item: DirectRow; reposted: boolean; now: number }) {
  const kind = item.article ? "Essay" : item.kind === "photo" ? "Photo" : item.kind === "video" ? "Video" : item.episode ? episodeKicker(item.episode.number, item.episode.seconds) : item.kind === "episode" ? "Audio" : "Note";
  const href = profileHref(item.actor_handle, item.actor_uri);
  return (
    <>
      <div className="flex items-baseline justify-between gap-2.5 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
        <span className="flex items-center gap-1.5 text-highlight">
          {item.pinned && (
            <>
              <Pin className="size-3" strokeWidth={2} aria-hidden />
              Pinned ·
            </>
          )}
          {reposted && <RepostMark className="size-3" strokeWidth={2} />}
          <span>{reposted ? "Repost" : kind}</span>
        </span>
        {item.occurred_at && <span className="text-muted-foreground tabular-nums">{relative(item.occurred_at, now)}</span>}
      </div>
      {reposted && (
        <div className="mt-3 flex min-w-0 items-center gap-2.5">
          <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={28} />
          <span className="flex min-w-0 items-baseline gap-2">
            {href ? (
              <Link href={href} className="truncate text-[14px] font-semibold hover:underline">
                {displayName(item)}
              </Link>
            ) : (
              <span className="truncate text-[14px] font-semibold">{displayName(item)}</span>
            )}
            {item.actor_handle && <span className="truncate text-[13.5px] text-muted-foreground">{domainOf(item.actor_handle)}</span>}
          </span>
        </div>
      )}
    </>
  );
}

/** A single row: avatar + meta + body + media. */
function Row({
  row,
  now,
  liked,
  boosted,
  onOpenMedia,
  lead = false,
  replyTo = null,
  followsAbove = false,
  inThread = { above: false, below: false },
  fresh = false,
  context = false,
}: {
  row: StreamRow;
  now: number;
  /** the large essay at the top of a page, as on her own */
  lead?: boolean;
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
  const groups = useContext(Groups);
  const threadVia = useContext(ThreadVia);
  const here = useContext(GroupPage);
  const via = groupOfRow(row.item, groups);
  const copy = unwrapCopy(row.item, via);
  // on the group's own page its boosts are simply its posts
  const atHome = here != null && (via?.actorUri === here.actorUri || row.item.actor_uri === here.actorUri || (row.item.reposters ?? []).some((p) => p.uri === here.actorUri));
  const reposter = via || atHome ? null : repostLine(row.item);
  const item = withoutGroupMention(copy ?? authorOf(row.item), [via, threadVia, here]);
  /** where a reply to this goes: its group, or the group its thread is in */
  const replyVia = via ?? threadVia;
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
  const asPage = useContext(AsPage);
  const people = useContext(People);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const own = useContext(OwnPosts);
  // her own post, passed on by a group: she can delete it from here
  const ownId = objectUri && !item.mine ? (own[objectUri] ?? null) : null;
  const [busy, startBusy] = useTransition();
  const hidden = people.hidden.get(item.actor_uri);
  const who = { handle: item.actor_handle, name: item.actor_name, avatar: item.actor_avatar };

  if (deleted) return null;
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
    people.enabled && !item.mine && !ownId && !copy && /^https?:\/\//.test(item.actor_uri)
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
    <article
      className={
        asPage ? `relative flex min-w-0 pt-[22px] pb-4 ${lead ? "border-b" : ""}` : `relative flex flex-wrap gap-x-3.5 ${inThread.above ? "pt-4" : "pt-5"} ${inThread.below ? "pb-4" : "pb-5"}`
      }
    >
      {asPage ? null : item.pinned ? (
        <span className="mb-1.5 flex w-full items-center gap-1.5 pl-[54px] text-[13px] text-muted-foreground">
          <Pin className="size-3.5" strokeWidth={1.6} />
          Pinned
        </span>
      ) : via && !atHome ? (
        <span className="mb-1.5 flex w-full items-center gap-1.5 pl-[54px]">
          <Link
            href={profileHref(via.handle, via.actorUri) ?? via.actorUri}
            className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] tracking-[0.08em] text-highlight uppercase hover:underline"
          >
            {via.private ? <Lock className="size-3 shrink-0" strokeWidth={2} /> : <Users className="size-3.5 shrink-0" strokeWidth={1.8} />}
            <span className="truncate">
              In {groupName(via)}
              {via.private ? " \u00b7 members only" : ""}
            </span>
          </Link>
        </span>
      ) : reposter ? (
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
      {!asPage && (() => {
        const avatar = <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={40} />;
        const href = item.mine || copy ? null : profileHref(item.actor_handle, item.actor_uri);
        return href ? (
          <Link href={href} aria-label={`${displayName(item)}'s profile`} className="h-fit shrink-0" style={{ borderRadius: "var(--av-r)" }}>
            {avatar}
          </Link>
        ) : (
          avatar
        );
      })()}
      <div className="min-w-0 flex-1">
        {lead && item.article && objectUri && <LeadPicture item={item} href={`/read?uri=${encodeURIComponent(objectUri)}`} media={media} />}
        {asPage ? <PageMeta item={item} reposted={reposter != null} now={now} /> : <Meta item={item} now={now} fresh={fresh} />}
        {(() => {
          const content = item.episode && objectUri ? (
          <EpisodePost episode={remoteEpisode(objectUri, item.episode)} kicker={!asPage} />
        ) : item.article ? (
          <RemoteArticleCard
            article={item.article}
            asPage={asPage}
            lead={lead}
            readHref={objectUri ? `/read?uri=${encodeURIComponent(objectUri)}` : null}
            teaser={item.summary ?? item.content}
            image={item.article.image ?? media.find((m) => m.type === "image")?.url ?? null}
          />
        ) : (
          <>
          <div className={asPage ? "mt-2.5" : "mt-1"}>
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
          {media
            .filter((m) => m.type === "audio")
            .map((m) => (
              <AudioAttachment key={m.url} track={plainTrack(objectUri ?? item.id, m, displayName(item))} />
            ))}
          {item.kind === "video" ? (
            <div
              className={`group relative mt-3 w-full cursor-zoom-in overflow-hidden rounded-(--r-media) bg-muted ${videoFrame(media.find((m) => m.type === "video"))}`}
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
            {/* her own post: nothing to repost or like */}
            {!ownId && (
              <>
                <BoostButton
                  objectUri={objectUri}
                  initialBoosted={boosted.has(objectUri)}
                  boostable={item.boostable ?? false}
                  count={item.shares ?? null}
                />
                <LikeButton objectUri={objectUri} initialLiked={liked.has(objectUri)} count={item.likes ?? null} />
              </>
            )}
            <div className="ml-auto">
              <PostMoreMenu
                url={objectUri}
                items={ownId ? [{ label: "Delete", icon: Trash2, destructive: true, onSelect: () => setConfirmDelete(true) }] : personItems}
              />
            </div>
          </div>
        )}
        {replying && objectUri && (
          <ReplyBox
            objectUri={objectUri}
            handle={item.activity_type === "Announce" ? null : item.actor_handle}
            group={replyVia}
            writer={replyVia && !copy && item.actor_uri !== replyVia.actorUri && /^https?:\/\//.test(item.actor_uri) ? { uri: item.actor_uri, name: firstName(item) } : null}
            onDone={({ delivered }) => {
              setReplying(false);
              setNotice(delivered ? null : "Reply saved to your profile, but their server didn't answer. Retry from there.");
            }}
          />
        )}
        {confirmDelete && ownId && (
          <div className="mt-2 rounded-xl bg-destructive/[0.07] p-3 text-[13.5px]">
            <p className="text-foreground">
              Delete this post? It goes from your Publik, from the group and from every server that has a copy.
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  startBusy(async () => {
                    const r = await deleteOwnPostAction(ownId).catch(() => ({ ok: false }));
                    if (r.ok) setDeleted(true);
                    else setNotice("Couldn\u2019t delete it. Try again.");
                  })
                }
                className="rounded-lg bg-destructive px-3 py-1.5 text-[13px] font-medium text-white hover:bg-destructive/90"
              >
                {busy ? "Deleting\u2026" : "Delete"}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-foreground hover:bg-muted"
              >
                Keep
              </button>
            </div>
          </div>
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
  const groups = useContext(Groups);
  const via = groupOfRow(group[0].item, groups);
  return (
    <ThreadVia.Provider value={via}>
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
    </ThreadVia.Provider>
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
  allHref = filterBase,
  layout = "rows",
  photoGrid = false,
  label = "People you follow",
  empty = { title: "Nothing new yet", text: "Nothing from the people you follow yet." },
  showFilters = true,
  endline = null,
  groups: joined = [],
  groupPage = null,
  ownPosts = {},
}: {
  /** her own posts in the rows (a group passed them on): post URL → id, so the ⋯ menu can delete them */
  ownPosts?: Record<string, string>;
  /** the stream is a group's own page: its boosts show as its posts, without "reposted" */
  groupPage?: FeedGroup | null;
  /** groups she's in: their posts say "In Alpha testers", and replies go back through them */
  groups?: FeedGroup[];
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
  /** where All links, when the page itself opens on another tab */
  allHref?: string;
  /** "columns": two columns without gaps, as on a Publik person's own page */
  layout?: "rows" | "columns";
  /** the Photos tab is a grid of the pictures, three across, Reels upright clips and Video wide ones, two across */
  photoGrid?: boolean;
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
  const groupMap = new Map(joined.map((g) => [g.actorUri, g]));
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
  const tiles = photoGrid && (filter === "photo" || filter === "video" || filter === "reel");
  // a grid shows no names, so it leaves out other people's photos they reposted
  const visible = rows.filter((r) => (filter === "all" || (filter === "reel" || tiles ? tabOf(r.item) : r.item.kind) === filter) && !(tiles && r.item.activity_type === "Announce"));

  // a page opens on its newest essay in large type, when that comes first (components/archive)
  const pageLead = layout === "columns" && visible[0]?.item.article && visible[0].item.activity_type === "Create" ? visible[0] : null;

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
    <Groups.Provider value={groupMap}>
    <GroupPage.Provider value={groupPage}>
<OwnPosts.Provider value={ownPosts}>
    <section className="flex flex-col gap-3" aria-label={label}>
      {showFilters && (
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <FilterTabs
            label="Stream filters"
            items={[{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => ({
              href: k === "all" ? allHref : `${filterBase}?stream=${k}`,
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
      ) : filter === "reel" ? (
        <ReelTiles rows={visible} now={now} liked={likedSet} boosted={boostedSet} />
      ) : tiles ? (
        <MediaTiles rows={visible} video={filter === "video"} onOpenMedia={(items, index, item) => setLightbox({ items, index, item })} />
      ) : layout === "columns" ? (
        <AsPage.Provider value={true}>
          <div className="-mt-3">
            {pageLead && (
              <Row row={pageLead} lead now={now} liked={likedSet} boosted={boostedSet} onOpenMedia={(items, index, item) => setLightbox({ items, index, item })} />
            )}
            <ArchiveColumns
              items={(pageLead ? visible.slice(1) : visible).map((row) => ({
                key: row.item.id,
                guess: 110 + Math.min(12, Math.ceil((row.item.content?.length ?? 0) / 55)) * 25 + (row.item.media_json && !row.item.article ? 420 : 0),
                node: (
                  <Row
                    key="row"
                    row={row}
                    now={now}
                    liked={likedSet}
                    boosted={boostedSet}
                    onOpenMedia={(items, index, item) => setLightbox({ items, index, item })}
                  />
                ),
              }))}
            />
          </div>
        </AsPage.Provider>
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
    </OwnPosts.Provider>
</GroupPage.Provider>
    </Groups.Provider>
    </People.Provider>
  );
}

/** The Photos and Video tabs on someone's profile, set like her own (components/photo-grid, components/video-grid). */
function MediaTiles({
  rows,
  video,
  onOpenMedia,
}: {
  rows: StreamRow[];
  video: boolean;
  onOpenMedia: (items: ExtractedMedia[], index: number, item: DirectRow) => void;
}) {
  const cells = rows.flatMap(({ item }) => {
    let media: ExtractedMedia[] = [];
    try {
      media = item.media_json ? JSON.parse(item.media_json) : [];
    } catch {}
    const at = media.findIndex((m) => m.type === (video ? "video" : "image"));
    return at < 0 ? [] : [{ item, media, at }];
  });
  return (
    <div className={`grid gap-1 overflow-hidden rounded-(--r-media) ${video ? "grid-cols-2" : "grid-cols-3"}`} role="group" aria-label={video ? "Video grid" : "Photo grid"}>
      {cells.map(({ item, media, at }) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onOpenMedia(media, at, item)}
          className={`group relative overflow-hidden bg-muted ${video ? "aspect-video" : "aspect-[4/5]"}`}
          aria-label={item.warning ? `Content warning: ${item.warning}. Show ${video ? "video" : "photo"}` : video ? "Play video" : media.length > 1 ? `Open post with ${media.length} images` : "Open photo"}
        >
          {video ? (
            <VideoThumb
              src={media[at].url}
              poster={media.find((m) => m.type === "image")?.url}
              alt=""
              className={item.warning ? "scale-110 blur-xl" : "transition-transform duration-300 group-hover:scale-105"}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={media[at].url}
              alt={item.warning ? "" : (media[at].alt ?? "")}
              loading="lazy"
              className={`h-full w-full object-cover transition-transform duration-300 ${item.warning ? "scale-110 blur-xl" : "group-hover:scale-105"}`}
            />
          )}
          {item.warning && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-tile/70 p-2 text-center text-[13px] leading-snug font-medium">
              <EyeOff className="size-4" strokeWidth={1.6} />
              <span className="line-clamp-3">{item.warning}</span>
            </span>
          )}
          {video && !item.warning && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                <Play className="ml-0.5 size-4 fill-current" />
              </span>
            </span>
          )}
          {!video && media.length > 1 && (
            <span className="absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
              <Layers className="size-3" />
              {media.length}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** The Reels tab on someone's profile: the same tiles and player as on her own page (components/reel-grid). */
function ReelTiles({ rows, now, liked, boosted }: { rows: StreamRow[]; now: number; liked: Set<string>; boosted: Set<string> }) {
  const [open, setOpen] = useState<{ reels: Reel[]; start: number } | null>(null);
  const own = useContext(OwnPosts);
  const cells = rows.flatMap(({ item }) => {
    let media: ExtractedMedia[] = [];
    try {
      media = item.media_json ? JSON.parse(item.media_json) : [];
    } catch {}
    const clip = media.find((m) => m.type === "video");
    if (!clip) return [];
    const uri = item.object_uri;
    const reel: Reel = {
      id: String(item.id),
      src: clip.url,
      poster: media.find((m) => m.type === "image")?.url ?? null,
      alt: clip.alt || null,
      caption: item.content ?? item.summary ?? null,
      time: item.occurred_at ? relative(item.occurred_at, now) : null,
      link: uri && /^https?:\/\//.test(uri) ? { href: uri, label: "Open original", external: true } : null,
    };
    return [{ item, reel }];
  });
  if (cells.length === 0) return null;
  const by = authorOf(cells[0].item);
  return (
    <>
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-(--r-media) sm:grid-cols-4" role="group" aria-label="Reels">
        {cells.map(({ item, reel }) => (
          <button
            key={reel.id}
            type="button"
            onClick={() => {
              // a reel behind a warning plays only when she picks it, never by scrolling on to it
              const reels = cells.filter((c) => !c.item.warning || c.reel.id === reel.id).map((c) => c.reel);
              setOpen({ reels, start: reels.indexOf(reel) });
            }}
            className="group relative aspect-[9/16] overflow-hidden bg-muted"
            aria-label={item.warning ? `Content warning: ${item.warning}. Play reel` : "Play reel"}
          >
            <VideoThumb
              src={reel.src}
              poster={reel.poster}
              alt=""
              className={item.warning ? "scale-110 blur-xl" : "transition-transform duration-300 group-hover:scale-105"}
            />
            {item.warning ? (
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-tile/70 p-2 text-center text-[13px] leading-snug font-medium">
                <EyeOff className="size-4" strokeWidth={1.6} />
                <span className="line-clamp-3">{item.warning}</span>
              </span>
            ) : (
              <ReelMark />
            )}
          </button>
        ))}
      </div>
      {open && (
        <ReelPlayer
          reels={open.reels}
          start={open.start}
          author={{ name: displayName(by), handle: by.actor_handle, avatar: by.actor_avatar }}
          ending="Those are the newest ones."
          actions={(reel) => {
            const item = cells.find((c) => c.reel.id === reel.id)?.item;
            const uri = item?.object_uri;
            if (!uri || own[uri]) return null;
            return (
              <>
                <BoostButton objectUri={uri} initialBoosted={boosted.has(uri)} boostable={item.boostable ?? false} count={item.shares ?? null} />
                <LikeButton objectUri={uri} initialLiked={liked.has(uri)} count={item.likes ?? null} />
              </>
            );
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/** The cover over a page's large essay. */
function LeadPicture({ item, media, href }: { item: DirectRow; media: ExtractedMedia[]; href: string }) {
  const src = item.article?.image ?? media.find((m) => m.type === "image")?.url;
  if (!src || item.warning) return null;
  return (
    <Link href={href} className="mb-[18px] block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" onError={(e) => (e.currentTarget.style.display = "none")} className="aspect-[16/7] w-full rounded-(--r-media) bg-muted object-cover" />
    </Link>
  );
}

/** Someone's article in the feed: opens in Publik's reader (/read), or on their site when we can't. */
function RemoteArticleCard({
  article,
  readHref,
  teaser,
  image,
  asPage = false,
  lead = false,
}: {
  /** in columns, where the line above already says Essay */
  asPage?: boolean;
  /** large, at the top of a page; its picture stands above (LeadPicture) */
  lead?: boolean;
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
  if (lead) {
    const link = readHref ? { href: readHref } : { href: article.url, target: "_blank", rel: "noopener noreferrer" };
    return (
      <>
        <h3 className="mt-2.5 max-w-[17ch] font-display text-[34px] leading-none tracking-[-0.022em] text-balance sm:text-[48px]">
          <Link {...link} className="hover:underline hover:decoration-1 hover:underline-offset-[6px]">
            {article.title}
          </Link>
        </h3>
        {teaser && <p className="mt-3 line-clamp-6 max-w-[52ch] font-serif text-[17px] leading-[1.5] text-ink-2">{teaser}</p>}
        <Link {...link} className="mt-[18px] mb-2 inline-flex items-center gap-1.5 border-b border-current pb-[3px] text-[14px] font-medium">
          Read the essay <span aria-hidden>→</span>
        </Link>
      </>
    );
  }
  const className = `group grid grid-cols-[minmax(0,1fr)_auto] gap-4 ${asPage ? "mt-1" : "mt-3 border-t pt-3.5"}`;
  const body = (
    <>
      <span className="min-w-0">
        {!asPage && (
          <span className="block font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">
            Essay{host ? ` · ${host}` : ""}
          </span>
        )}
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
  const slides = video ? [{ url: video.url, type: "video" as const, alt: video.alt, poster: items.find((m) => m.type === "image")?.url }] : items.flatMap((m) => (m.type === "image" ? [{ url: m.url, type: m.type, alt: m.alt }] : []));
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
