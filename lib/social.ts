/**
 * Reading model (brief §4 + 2026-12-18 decision): /following is the private
 * chronological read of followed actors; /inbox is grouped catch-up
 * (replies, mentions, boosts). Federation writes here; pages read.
 */
import { db, newId } from "@/db/client";
import { stripHtml } from "@/lib/text";

export type InboxItem = {
  id: string;
  activity_type: string;
  activity_id: string | null;
  actor_uri: string;
  actor_name: string | null;
  actor_handle: string | null;
  object_uri: string | null;
  kind: string | null;
  summary: string | null;
  content: string | null;
  media_json: string | null;
  in_reply_to: string | null;
  is_mention: number;
  direct: number;
  occurred_at: string | null;
  read_at: string | null;
};

export type FollowingRow = {
  actor_uri: string;
  handle: string | null;
  name: string | null;
  state: "pending" | "accepted";
  followed_at: string;
};

/** Derive a Publik kind for a remote object. */
export function deriveKind(input: {
  types?: string[];
  hasMedia?: boolean;
  summary?: boolean;
}): "note" | "photo" | "article" | "video" | "story" {
  if (input.types?.includes("Video")) return "video";
  if (input.types?.includes("Article") || input.hasMedia !== true && input.summary === true) return "article";
  if (input.types?.includes("Image")) return "photo";
  if (input.hasMedia) return "photo";
  return "note";
}

export function upsertInboxItem(row: {
  activityType: string;
  activityId?: string | null;
  actorUri: string;
  actorName?: string | null;
  actorHandle?: string | null;
  objectUri?: string | null;
  kind?: string | null;
  summary?: string | null;
  content?: string | null;
  media?: unknown[] | null;
  inReplyTo?: string | null;
  isMention?: boolean;
  direct?: boolean;
  occurredAt?: string | null;
  objectJson?: string | null;
}): void {
  // One row per object per activity type — re-deliveries and updates overwrite.
  const id =
    row.objectUri != null
      ? `${row.activityType}:${row.objectUri}`
      : row.activityId ?? `${row.activityType}:${row.actorUri}:${newId()}`;
  db.prepare(
    `INSERT INTO inbox_items
       (id, activity_type, activity_id, actor_uri, actor_name, actor_handle,
        object_uri, kind, summary, content, media_json, in_reply_to,
        is_mention, direct, occurred_at, object_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       activity_id=excluded.activity_id,
       actor_name=excluded.actor_name,
       actor_handle=excluded.actor_handle,
       kind=excluded.kind,
       summary=excluded.summary,
       content=excluded.content,
       media_json=excluded.media_json,
       occurred_at=excluded.occurred_at,
       object_json=excluded.object_json`,
  ).run(
    id,
    row.activityType,
    row.activityId ?? null,
    row.actorUri,
    row.actorName ?? null,
    row.actorHandle ?? null,
    row.objectUri ?? null,
    row.kind ?? null,
    row.summary ?? null,
    stripHtml(row.content ?? ""),
    row.media && row.media.length > 0 ? JSON.stringify(row.media) : null,
    row.inReplyTo ?? null,
    row.isMention ? 1 : 0,
    row.direct ? 1 : 0,
    row.occurredAt ?? new Date().toISOString(),
    row.objectJson ?? null,
  );
}

export function deleteInboxItem(objectUri: string): void {
  db.prepare("DELETE FROM inbox_items WHERE object_uri = ?").run(objectUri);
}

export function listInboxItems(): InboxItem[] {
  const rows = db
    .prepare("SELECT * FROM inbox_items ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT 200")
    .all() as unknown as InboxItem[];
  return rows.map((r) => ({ ...r }));
}

export type FollowingItem = {
  id: string;
  activity_type: string;
  actor_uri: string;
  actor_name: string | null;
  actor_handle: string | null;
  object_uri: string | null;
  kind: string | null;
  summary: string | null;
  content: string | null;
  media_json: string | null;
  in_reply_to: string | null;
  is_mention: number;
  occurred_at: string | null;
  read_at: string | null;
};

/** Following-stream rows for the split home — trimmed (no object_json payloads). */
export function listFollowingRows(): FollowingItem[] {
  const rows = db
    .prepare(
      `SELECT id, activity_type, direct, actor_uri, actor_name, actor_handle, object_uri, kind, summary,
              content, media_json, in_reply_to, is_mention, occurred_at, read_at
       FROM inbox_items
       WHERE activity_type IN ('Create', 'Announce') AND direct = 0
       ORDER BY COALESCE(occurred_at, created_at) DESC
       LIMIT 120`,
    )
    .all() as unknown as FollowingItem[];
  // null-prototype rows cannot cross the Server→Client boundary — plain literals
  return rows.map((r) => ({ ...r }));
}

export function findInboxByObjectUri(objectUri: string): InboxItem | null {
  const row = db.prepare("SELECT * FROM inbox_items WHERE object_uri = ? LIMIT 1").get(objectUri) as
    | InboxItem
    | undefined;
  return row ? { ...row } : null;
}

export function repliesToObject(objectUri: string): InboxItem[] {
  // replies cite whatever origin the post was published under — match by tail
  const postId = objectUri.split("/posts/")[1];
  const rows = db
    .prepare(
      "SELECT * FROM inbox_items WHERE activity_type = 'Create' AND in_reply_to LIKE '%' || ? ORDER BY COALESCE(occurred_at, created_at) ASC",
    )
    .all("/posts/" + postId) as unknown as InboxItem[];
  return rows.map((r) => ({ ...r }));
}

export type StreamRow = {
  item: FollowingItem;
  depth: 0 | 1 | 2;
  /** set when we have never seen the parent — the stream explains the context */
  unknownParent: boolean;
};

/**
 * Thread the followed-people stream (2026-12-19, Anna's report): replies nest
 * under the parent when we have it; replies to her own posts stay out of the
 * stream entirely (they surface in the inbox and under her permalink).
 */
export function listStreamThreaded(origin: string, handle: string): StreamRow[] {
  const rows = listFollowingRows();
  const minePathRe = new RegExp("/posts/([a-f0-9]{1,12})$");
  const byObject = new Map<string, FollowingItem>();
  for (const r of rows) if (r.object_uri) byObject.set(r.object_uri, r);

  const isReplyToMine = (uri: string | null): boolean => {
    if (!uri) return false;
    const m = minePathRe.exec(uri);
    if (!m) return false;
    return Boolean(db.prepare("SELECT id FROM posts WHERE id = ?").get(m[1]));
  };

  const childrenOf = (parentUri: string): FollowingItem[] =>
    rows
      .filter((r) => r.in_reply_to === parentUri && r.object_uri)
      .sort((a, b) => (a.occurred_at ?? a.id).localeCompare(b.occurred_at ?? b.id));

  const out: StreamRow[] = [];
  const seen = new Set<string>();
  const pushWithChildren = (item: FollowingItem, depth: 0 | 1 | 2) => {
    seen.add(item.id);
    out.push({ item, depth, unknownParent: false });
    if (depth >= 2) return;
    for (const child of childrenOf(item.object_uri ?? "")) {
      if (!seen.has(child.id)) pushWithChildren(child, (depth + 1) as 1 | 2);
    }
  };

  for (const r of rows) {
    if (seen.has(r.id)) continue;
    // a reply to her own post: inbox shows it, the stream does not
    if (isReplyToMine(r.in_reply_to ?? null)) {
      seen.add(r.id);
      continue;
    }
    const parent = r.in_reply_to ? byObject.get(r.in_reply_to) : undefined;
    if (r.in_reply_to && parent) {
      pushWithChildren(parent, 0); // parent comes first even if it arrived later
      continue;
    }
    // a reply we cannot place: keep it at top level, say so
    out.push({ item: r, depth: 0, unknownParent: Boolean(r.in_reply_to) });
    seen.add(r.id);
  }
  return out;
}

export type ThreadParticipant = {
  actorUri: string;
  actorHandle: string | null;
  actorName: string | null;
  lastSeen: string;
};

/**
 * Conversation discovery (Anna, 2026-12-19): the strangers your followed
 * people talk with are the natural people to follow. Everyone who appears
 * in arrived threads, minus you and everyone already followed/pending.
 */
export function listThreadParticipants(displayHandle: string, handle: string): ThreadParticipant[] {
  const rows = db
    .prepare(
      `SELECT actor_uri, actor_name, actor_handle, MAX(COALESCE(occurred_at, created_at)) AS last_seen
       FROM inbox_items
       WHERE activity_type = 'Create'
         AND actor_uri IS NOT NULL
         AND (actor_handle IS NULL OR actor_handle != ?)
         AND (actor_uri NOT LIKE '%' || '/users/' || ?)
         AND actor_uri NOT IN (SELECT actor_uri FROM following)
       GROUP BY actor_uri
       ORDER BY last_seen DESC
       LIMIT 12`,
    )
    .all(displayHandle, handle) as ThreadParticipant[];
  return rows.map((r) => ({ ...r }));
}

export function markInboxRead(): void {
  db.prepare("UPDATE inbox_items SET read_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE read_at IS NULL").run();
}

export function unreadCount(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM inbox_items WHERE read_at IS NULL").get() as { n: number }).n;
}

export function listFollowing(): FollowingRow[] {
  return db
    .prepare("SELECT actor_uri, handle, name, state, followed_at FROM following ORDER BY followed_at DESC")
    .all() as unknown as FollowingRow[];
}

export function markFollowingAccepted(actorUri: string): void {
  db.prepare("UPDATE following SET state = 'accepted' WHERE actor_uri = ?").run(actorUri);
}

export function removeFollowing(actorUri: string): void {
  db.prepare("DELETE FROM following WHERE actor_uri = ?").run(actorUri);
}

export function countFollowers(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM followers").get() as { n: number }).n;
}

export type SinceSummary = {
  byActor: { actorUri: string; name: string | null; handle: string | null; count: number; latest: string }[];
  mentions: number;
  replies: number;
  boosts: number;
};

/** "Who published anything?" — everything stored since the given point. */
export function summarySince(lastSeenIso: string | null): SinceSummary {
  const since = lastSeenIso ?? "1970-01-01T00:00:00Z";
  const byActor = (
    db
      .prepare(
        `SELECT actor_uri AS actorUri, actor_name AS name, actor_handle AS handle,
                COUNT(*) AS count, MAX(COALESCE(occurred_at, created_at)) AS latest
         FROM inbox_items
         WHERE activity_type = 'Create' AND created_at > ?
         GROUP BY actor_uri
         ORDER BY latest DESC`,
      )
      .all(since) as SinceSummary["byActor"]
  )
    .slice(0, 8)
    .map((a) => ({ ...a }));
  const unread = (type: "mentions" | "replies" | "boosts") => {
    const where =
      type === "mentions"
        ? "is_mention = 1"
        : type === "replies"
          ? "is_mention = 0 AND in_reply_to IS NOT NULL"
          : "activity_type = 'Announce'";
    return (db
      .prepare(`SELECT COUNT(*) AS n FROM inbox_items WHERE read_at IS NULL AND ${where}`)
      .get() as { n: number }).n;
  };
  return { byActor, mentions: unread("mentions"), replies: unread("replies"), boosts: unread("boosts") };
}
