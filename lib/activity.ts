/**
 * Activity: public reactions to HER — replies to her posts, mentions,
 * boosts and likes of her posts, new followers, people she follows who moved, and friends she invited (lib/arrivals). Distinct from the Inbox (direct messages)
 * and from the stream (what people she follows post).
 */
import { db } from "@/db/client";
import { countFollowRequests } from "@/lib/follow-requests";
import { reminderDue } from "@/lib/telling";
import { updateDue } from "@/lib/version";
import { countNewComments, readComments } from "@/lib/comments";
import { countWaitingIntroductions } from "@/lib/introductions";
import { countGroupsWaiting } from "@/lib/waiting";
import { tagsActor } from "@/lib/addressing";
import { warningOf } from "@/lib/sensitive";
import { config } from "@/lib/config";

/** Her posts are matched by the /posts/{id} tail on any host — the public origin changes (tunnels). */
const LOCAL_POST = /\/posts\/([a-f0-9]{1,12})$/;

export function localPostIdOf(uri: string | null | undefined, exists: (id: string) => boolean = postExists): string | null {
  if (!uri) return null;
  const id = LOCAL_POST.exec(uri)?.[1];
  return id && exists(id) ? id : null;
}

/**
 * Her own posts among feed rows (a group passes them on, so they come back
 * as its boosts): post URL → post id, for Delete in the ⋯ menu. Only rows
 * written by her own actor count.
 */
export function ownPostIds(items: { actor_uri: string; object_uri: string | null; origin?: { uri: string } | null }[]): Record<string, string> {
  const me = `/users/${config.handle}`;
  const out: Record<string, string> = {};
  for (const it of items) {
    // a boost's writer is its origin; the booster (the group) is actor_uri
    const writer = it.origin?.uri ?? it.actor_uri;
    if (!it.object_uri || !writer.endsWith(me)) continue;
    const id = localPostIdOf(it.object_uri);
    if (id) out[it.object_uri] = id;
  }
  return out;
}

function postExists(id: string): boolean {
  return Boolean(db.prepare("SELECT 1 FROM posts WHERE id = ?").get(id));
}

export type ActivityReason = "reply" | "mention" | "boost" | "like" | "follow" | "move" | "arrive";

type Classifiable = {
  activity_type: string;
  object_uri: string | null;
  in_reply_to: string | null;
  is_mention: number;
  direct: number;
};

/**
 * Why a stored row is Activity, or null when it isn't. A reply to her post
 * wins over "mention" (replies usually @-mention her too). DMs are never
 * Activity — they belong to the Inbox.
 */
export function classifyActivity(row: Classifiable, isMine: (uri: string | null) => boolean): ActivityReason | null {
  if (row.direct) return null;
  switch (row.activity_type) {
    case "Create":
      if (isMine(row.in_reply_to)) return "reply";
      return row.is_mention ? "mention" : null;
    case "Announce":
      return isMine(row.object_uri) ? "boost" : null;
    case "Like":
      return isMine(row.object_uri) ? "like" : null;
    case "Follow":
      return "follow";
    case "Move":
      return "move";
    case "Arrive":
      return "arrive";
    default:
      return null;
  }
}

export type ActivityItem = {
  id: string;
  reason: ActivityReason;
  actor_uri: string;
  actor_name: string | null;
  actor_handle: string | null;
  actor_avatar: string | null;
  object_uri: string | null;
  content: string | null;
  /** marked sensitive by its author: the warning it folds behind (lib/sensitive) */
  warning: string | null;
  occurred_at: string | null;
  read_at: string | null;
  /** the post of hers this is about (reply target, boosted or liked post) */
  post: { id: string; kind: string; title: string | null; body: string; slug: string | null } | null;
};

/** Candidate rows — cheap SQL prefilter, exact rule in classifyActivity. */
type Candidate = Classifiable & Omit<ActivityItem, "reason" | "post" | "warning"> & { summary: string | null; object_json: string | null };

function candidates(): Candidate[] {
  return (
    db
      .prepare(
        `SELECT id, activity_type, actor_uri, actor_name, actor_handle, actor_avatar, object_uri, in_reply_to,
                is_mention, direct, content, summary, object_json, occurred_at, read_at
         FROM inbox_items
         WHERE direct = 0 AND actor_uri NOT IN (SELECT actor_uri FROM muted_people) AND (
           activity_type IN ('Announce', 'Like', 'Follow', 'Move', 'Arrive')
           OR (activity_type = 'Create' AND (is_mention = 1 OR in_reply_to LIKE '%/posts/%'))
         )
         -- followers who moved here arrive by the hundred: they don't push out the rest
         AND (activity_type != 'Follow' OR id IN (
           SELECT id FROM inbox_items WHERE activity_type = 'Follow' ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT 100
         ))
         ORDER BY COALESCE(occurred_at, created_at) DESC
         LIMIT 300`,
      )
      .all() as unknown as Candidate[]
  ).map((r) => ({ ...r }));
}

let mentionsRepaired = false;

/**
 * Once per server start: posts stored before a Mention tag counted (or
 * stored from a thread fetch, without their addressing) that do tag her
 * become mentions. Before 2026-12-20 only the to/cc addressing counted.
 */
function repairMentions(): void {
  if (mentionsRepaired) return;
  mentionsRepaired = true;
  const me = `${config.origin}/users/${config.handle}`;
  const rows = db
    .prepare("SELECT id, object_json FROM inbox_items WHERE activity_type = 'Create' AND is_mention = 0 AND object_json LIKE '%Mention%'")
    .all() as { id: string; object_json: string | null }[];
  const mark = db.prepare("UPDATE inbox_items SET is_mention = 1 WHERE id = ?");
  for (const r of rows) if (tagsActor(r.object_json, me)) mark.run(r.id);
}

export function listActivity(): ActivityItem[] {
  repairMentions();
  const postOf = db.prepare("SELECT id, kind, title, body, CASE WHEN content_html IS NOT NULL THEN slug END AS slug FROM posts WHERE id = ?");
  const isMine = (uri: string | null) => localPostIdOf(uri) != null;
  const out: ActivityItem[] = [];
  for (const row of candidates()) {
    const reason = classifyActivity(row, isMine);
    if (!reason) continue;
    const target = reason === "reply" ? row.in_reply_to : reason === "mention" ? null : row.object_uri;
    const postId = localPostIdOf(target);
    const post = postId ? (postOf.get(postId) as ActivityItem["post"] | undefined) : undefined;
    out.push({
      id: row.id,
      reason,
      actor_uri: row.actor_uri,
      actor_name: row.actor_name,
      actor_handle: row.actor_handle,
      actor_avatar: row.actor_avatar,
      object_uri: row.object_uri,
      content: row.content,
      warning: warningOf(row.object_json, row.summary),
      occurred_at: row.occurred_at,
      read_at: row.read_at,
      post: post ? { ...post } : null,
    });
  }
  return out;
}

/**
 * `requests` = follow requests waiting for her, `groups` = join requests and
 * first posts waiting in her groups, `reminders` = one she asked for (lib/telling),
 * `updates` = a newer Publik for a copy she runs herself (lib/version);
 * they count until answered, not until seen.
 */
export type ActivityCounts = Record<ActivityReason, number> & { requests: number; groups: number; reminders: number; updates: number; comments: number; total: number };

/** Unread Activity, by reason — drives the header badge and the feed strip. */
export function unreadActivityCounts(): ActivityCounts {
  const requests = countFollowRequests();
  const groups = countGroupsWaiting();
  const reminders = reminderDue() ? 1 : 0;
  const updates = updateDue() ? 1 : 0;
  const comments = countNewComments() + countWaitingIntroductions();
  const counts: ActivityCounts = { reply: 0, mention: 0, boost: 0, like: 0, follow: 0, move: 0, arrive: 0, requests, groups, reminders, updates, comments, total: requests + groups + reminders + updates + comments };
  for (const item of listActivity()) {
    if (item.read_at != null) continue;
    counts[item.reason]++;
    counts.total++;
  }
  return counts;
}

/** Opening Activity reads it. Only Activity rows are touched — never DMs or the stream. */
export function markActivityRead(): number {
  const ids = listActivity()
    .filter((i) => i.read_at == null)
    .map((i) => i.id);
  const mark = db.prepare("UPDATE inbox_items SET read_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ? AND read_at IS NULL");
  for (const id of ids) mark.run(id);
  readComments();
  return ids.length;
}

/**
 * The badge in the iPhone app: without what waits in groups, reminders, updates and people who
 * moved or came along (lib/arrivals), because the app doesn't show those yet and its badge would never clear.
 */
export function appActivityCount(): number {
  const counts = unreadActivityCounts();
  return counts.total - counts.groups - counts.reminders - counts.updates - counts.comments - counts.move - counts.arrive;
}
