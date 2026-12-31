/**
 * Following, Activity and Messages for the native app. The rules are the
 * website's own (lib/social, lib/activity, lib/direct); this only settles
 * what the page components settle while drawing (who a repost is by, what
 * a reply answers, which reactions fold into one row) so the app draws the
 * same thing without repeating them.
 */
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { splitTrailingHashtags } from "@/lib/hashtags";
import { withoutLeadingMention } from "@/lib/text";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { followingStates, type FollowState } from "@/lib/followers";
import type { ExtractedMedia } from "@/lib/attachments";
import type { FollowingItem, StreamRow } from "@/lib/social";
import type { ActivityItem } from "@/lib/activity";
import { mediaLabel, type Conversation } from "@/lib/direct";
import type { FollowRequest } from "@/lib/follow-requests";
import type { Repost } from "@/lib/reposts";
import { appKind, serializeMedia } from "@/lib/app-json";
import type { Post } from "@/lib/posts";
import { groupOfRow, unwrapCopy, withoutGroupMention, type FeedGroup } from "@/lib/feed-groups";
import { replyAudience } from "@/lib/group-audience";
import { groupOfPost, myGroups } from "@/lib/joined-groups";
import type { RemoteStoryGroup } from "@/lib/remote-stories";

const web = (v: string | null | undefined): string | null => (v && /^https?:\/\//.test(v) ? v : null);

/** Name, else handle, else their server: never a blank author line. */
function nameOf(name: string | null, handle: string | null, uri: string): string {
  // custom emoji arrive as :shortcode: text; without their pictures they are noise
  const clean = name?.replace(/:[\w-]+:/g, "").replace(/\s+/g, " ").trim();
  if (clean) return clean;
  if (handle) return handle;
  try {
    return new URL(uri).hostname;
  } catch {
    return "Unknown";
  }
}

export function appPerson(uri: string, name: string | null, handle: string | null, avatar: string | null, follow: FollowState = "none") {
  return { uri, name: nameOf(name, handle, uri), handle, avatarUrl: web(avatar), follow };
}

function appMedia(media: ExtractedMedia[]) {
  return media
    .filter((m) => web(m.url) && m.type !== "audio")
    .map((m, i) => ({ id: `${i}:${m.url}`, type: m.type, mime: m.mime, alt: m.alt || null, width: null, height: null, url: m.url }));
}

function parseMedia(json: string | null): ExtractedMedia[] {
  try {
    const media: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(media) ? (media as ExtractedMedia[]) : [];
  } catch {
    return [];
  }
}

/** "@a@x.social @b hello" → who it opens with, and "hello". A reply that is only mentions keeps them. */
function splitLeadingMentions(text: string): { mentions: string[]; rest: string } {
  const lead = /^(?:\s*@[\w.-]+(?:@[\w.-]+)?[\s,]*)+/.exec(text)?.[0] ?? "";
  const rest = text.slice(lead.length).trim();
  if (!lead || !rest) return { mentions: [], rest: text };
  return { mentions: lead.match(/@[\w.-]+(?:@[\w.-]+)?/g) ?? [], rest };
}

/** "Lea", "Lea and Sam", "Lea and 2 others" */
function repostLine(item: FollowingItem): string | null {
  const names = (item.reposters ?? []).map((p) => nameOf(p.name, p.handle, p.uri));
  if (names.length === 0) return item.activity_type === "Announce" ? nameOf(item.actor_name, item.actor_handle, item.actor_uri) : null;
  if (names.length === 1) return names[0];
  return names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]} and ${names.length - 1} others`;
}

/** The stream as threads: one per top-level post, its replies after it. */
export function appThreads(rows: StreamRow[], since: string | null) {
  const states = followingStates();
  const liked = new Set(likedUris());
  const boosted = new Set(boostedUris());
  const joined = new Map<string, FeedGroup>(myGroups().map((g) => [g.actorUri, g]));
  const follows = (uri: string) => states.get(uri) === "accepted" || joined.has(uri);
  const isFresh = (r: StreamRow) =>
    since != null && follows(r.item.actor_uri) && r.item.occurred_at != null && Date.parse(r.item.occurred_at) > Date.parse(since);
  const mine = getProfile();

  // a repost's row is the reposter's; the post is by whoever wrote it
  const authorOf = (i: FollowingItem) =>
    i.activity_type === "Announce" && i.origin
      ? appPerson(i.origin.uri, i.origin.name, i.origin.handle, i.origin.avatar, states.get(i.origin.uri))
      : i.mine
        ? { ...appPerson(i.actor_uri, i.actor_name, i.actor_handle, null, "accepted"), avatarUrl: mine.avatarUrl?.startsWith("/") ? mine.avatarUrl : null }
        : appPerson(i.actor_uri, i.actor_name, i.actor_handle, i.actor_avatar, states.get(i.actor_uri));

  const groups: StreamRow[][] = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last[0].rootId === row.rootId) last.push(row);
    else groups.push([row]);
  }

  return groups.map((group) => {
    const threadVia = groupOfRow(group[0].item, joined);
    const names = new Map(group.map((r) => [r.item.object_uri, authorOf(r.item).name]));
    const replies = group.slice(1);
    // the reply that put the thread in her feed: the newest by someone she follows, else the last
    const focus =
      replies
        .filter((r) => follows(r.item.actor_uri))
        .sort((a, b) => (b.item.occurred_at ?? "").localeCompare(a.item.occurred_at ?? ""))[0] ?? replies[replies.length - 1];
    return {
      id: group[0].item.id,
      /** what stays in sight when a long thread is folded */
      focusId: focus?.item.id ?? null,
      fresh: group.some(isFresh),
      posts: group.map((row, i) => {
        // through a group she's in: said once above the post, not as a repost
        const via = groupOfRow(row.item, joined);
        const item = withoutGroupMention(unwrapCopy(row.item, via) ?? row.item, [via, threadVia]);
        const uri = web(item.object_uri);
        const replyVia = via ?? threadVia ?? (uri ? groupOfPost(uri) : null);
        const { mentions, rest } = item.in_reply_to ? splitLeadingMentions(item.content ?? "") : { mentions: [], rest: item.content ?? "" };
        const { text, tags } = splitTrailingHashtags(rest);
        const media = parseMedia(item.media_json);
        // directly under the post it answers, the reply needs no line saying so
        const under = i > 0 && item.in_reply_to != null && group[i - 1].item.object_uri === item.in_reply_to;
        const known = item.in_reply_to ? names.get(item.in_reply_to) : null;
        return {
          id: item.id,
          uri,
          mine: item.mine ?? false,
          author: authorOf(item),
          repostedBy: via ? null : repostLine(item),
          group: via ? { name: via.name || via.handle, handle: via.handle, uri: via.actorUri, membersOnly: via.private } : null,
          /** where a reply goes, when that's a group */
          replyNote: replyVia ? replyAudience(replyVia) : null,
          replyingTo: under ? null : (known ?? mentions[0]?.replace(/^@/, "").split("@")[0] ?? null),
          // audio that isn't an episode is a plain note
          kind: item.episode ? "article" : item.kind === "episode" ? "note" : (item.kind ?? "note"),
          summary: item.warning ? null : item.summary,
          warning: item.warning ?? null,
          text,
          tags,
          at: item.occurred_at,
          fresh: isFresh(row),
          article: item.article
            ? {
                title: item.article.title,
                url: item.article.url,
                image: web(item.article.image ?? media.find((m) => m.type === "image")?.url),
                teaser: item.summary ?? item.content,
              }
            : item.episode
              ? { title: item.episode.title, url: item.episode.url, image: web(item.episode.picture), teaser: item.episode.quote ?? item.episode.show }
              : null,
          media: item.article || item.episode ? [] : appMedia(media),
          liked: uri != null && liked.has(uri),
          boosted: uri != null && boosted.has(uri),
          boostable: item.boostable ?? false,
          replies: item.replies ?? 0,
          likes: item.likes ?? null,
          boosts: item.shares ?? null,
        };
      }),
    };
  });
}

/** Her reposts among a page of her own posts. */
export function appRepost(r: Repost) {
  const { text, tags } = splitTrailingHashtags(r.text ?? "");
  return {
    uri: r.object_uri,
    url: r.url ?? r.object_uri,
    at: r.at,
    author: appPerson(r.author.uri, r.author.name, r.author.handle, r.author.avatar),
    text,
    tags,
    media: appMedia(r.media),
  };
}

type Activity = {
  id: string;
  type: "reply" | "mention" | "follow" | "like" | "boost";
  unread: boolean;
  at: string | null;
  people: ReturnType<typeof appPerson>[];
  uri: string | null;
  text: string | null;
  warning: string | null;
  post: { id: string; kind: string; excerpt: string } | null;
};

/** Activity rows; likes (or reposts) of the same post fold into one, read and unread apart, as on the web. */
export function appActivity(items: ActivityItem[]): Activity[] {
  const states = followingStates();
  const out: Activity[] = [];
  const folded = new Map<string, Activity>();
  for (const i of items) {
    if (i.reason === "move" || i.reason === "arrive") continue; // the app doesn't know these rows yet
    const person = appPerson(i.actor_uri, i.actor_name, i.actor_handle, i.actor_avatar, states.get(i.actor_uri));
    const reaction = i.reason === "like" || i.reason === "boost";
    const key = `${i.reason}:${i.read_at == null}:${i.post?.id ?? i.object_uri ?? i.id}`;
    const same = reaction ? folded.get(key) : undefined;
    if (same) {
      same.people.push(person);
      continue;
    }
    const talk = i.reason === "reply" || i.reason === "mention";
    const row: Activity = {
      id: i.id,
      type: i.reason,
      unread: i.read_at == null,
      at: i.occurred_at,
      people: [person],
      uri: talk ? web(i.object_uri) : null,
      text: talk && i.content ? withoutLeadingMention(i.content, config.handle) : null,
      warning: talk ? i.warning : null,
      post: i.post ? { id: i.post.id, kind: appKind(i.post.kind), excerpt: (i.post.title ?? i.post.body).trim().slice(0, 200) } : null,
    };
    if (reaction) folded.set(key, row);
    out.push(row);
  }
  return out;
}

export function appFollowRequest(r: FollowRequest) {
  return { ...appPerson(r.actor_uri, r.name, r.handle, r.avatar, followingStates().get(r.actor_uri)), at: r.created_at };
}

/**
 * One conversation. In a request nothing from their server is passed on, no
 * picture and no address: loading it would show them she has looked.
 */
export function appConversation(c: Conversation, request = false) {
  return {
    person: appPerson(c.actorUri, c.name, c.handle, request ? null : c.avatar),
    /** from someone she doesn't know yet: accept, delete or block */
    request,
    unread: c.unread,
    lastAt: c.lastAt,
    /** the message an answer goes to */
    replyTo: c.replyToItemId,
    messages: c.messages.map((m) => ({
      id: m.id,
      mine: m.from === "me",
      at: m.at,
      text: m.from === "me" ? m.body : withoutLeadingMention(m.body ?? "", config.handle),
      summary: m.from === "them" ? m.summary : null,
      /** hers only: "pending" | "ok" | "failed" */
      state: m.from === "me" ? m.state : null,
      /** theirs keep their full address, hers are paths here, like other media */
      /** what a message without words shows in the list: "Photo", "3 photos" */
      attached: mediaLabel(m.media) || null,
      /** a content warning to fold their pictures behind, and who else it went to */
      warning: m.from === "them" ? m.warning : null,
      others: m.from === "them" ? m.others : [],
      media: request ? [] : m.from === "me" ? m.media.map((p) => ({ id: p.id, type: "image", mime: p.mime, alt: p.alt_text, width: p.width, height: p.height, url: p.path })) : appMedia(m.media),
    })),
  };
}

/** One of her own live stories; `liked` is null because she can't love her own. */
export function appOwnStory(p: Post) {
  return {
    id: p.id,
    body: p.body,
    at: p.published_at ?? p.created_at,
    expiresAt: p.expires_at,
    style: p.story_style,
    liked: null,
    media: p.media.map(serializeMedia),
  };
}

/** Someone's live stories, oldest first; their media comes through this server, which fetches it signed as her. */
export function appStoryGroup(g: RemoteStoryGroup, loved: Set<string>) {
  return {
    person: appPerson(g.actorUri, g.name, g.handle, g.avatar, "accepted"),
    stories: g.stories.map((s) => ({
      id: s.id,
      body: s.body,
      at: s.published_at,
      expiresAt: s.expires_at,
      style: s.style,
      liked: loved.has(s.id),
      media: s.media.map((m) => ({ id: m.url, type: m.media_type, mime: m.mime, alt: m.alt_text, width: null, height: null, url: m.url })),
    })),
  };
}
