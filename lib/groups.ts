/**
 * Groups. A group is a second
 * fediverse account on this Publik, of type Group, that the owner runs.
 * People join by following it and post by mentioning it; the group passes
 * accepted posts on to every member as a boost (FEP-1b12, the pattern
 * Lemmy, Friendica and PeerTube use). Posts stay on their authors' servers:
 * the group keeps only a list of what it shared and a text copy for its
 * web page.
 *
 * Its tables live here, not in
 * db/client.ts, so the feature stays in one place.
 */
import type { Paper } from "@/lib/events/paper";
import { db, newId, setUpTables } from "@/db/client";
import { config } from "@/lib/config";
import { audienceOf } from "@/lib/addressing";
import { isEmailMemberUri, normalizeTarget } from "@/lib/people-href";
import { getSetting, setSetting } from "@/lib/settings";
import { defaultPostLanguage } from "@/lib/languages";
import { toGroupLanguage, type GroupLanguage } from "@/lib/group-words";

setUpTables(() => {
  db.exec(`
-- one row per group this Publik runs; id is its handle (@id@host)
CREATE TABLE IF NOT EXISTS groups (
  id                 TEXT PRIMARY KEY,
  name               TEXT NOT NULL,
  summary            TEXT NOT NULL DEFAULT '',
  rules              TEXT NOT NULL DEFAULT '',
  -- 'open': anyone who follows is in · 'approve': the owner lets each person in
  join_mode          TEXT NOT NULL DEFAULT 'open',
  -- 'members': every member can post · 'owner': only the owner (an announcement channel)
  post_mode          TEXT NOT NULL DEFAULT 'members',
  -- a new member's first post waits for the owner's OK
  review_first_post  INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- who is in a group (its followers), who asked, and who is blocked
CREATE TABLE IF NOT EXISTS group_members (
  group_id         TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  actor_uri        TEXT NOT NULL,
  inbox_uri        TEXT NOT NULL,
  shared_inbox     TEXT,
  follow_activity  TEXT,
  handle           TEXT,
  name             TEXT,
  avatar           TEXT,
  -- 'member' · 'pending' (asked to join) · 'blocked'
  state            TEXT NOT NULL DEFAULT 'member',
  -- set once the owner has OK'd a first post (or turned review off)
  trusted          INTEGER NOT NULL DEFAULT 0,
  joined_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (group_id, actor_uri)
);

-- everything posted into a group: shared, waiting for the owner, or removed.
-- Members' posts are remote (object_uri on their server); the group's own
-- posts (by the owner) have a local_id and are served from /posts/{local_id}.
CREATE TABLE IF NOT EXISTS group_posts (
  id             TEXT PRIMARY KEY,
  group_id       TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  object_uri     TEXT NOT NULL,
  local_id       TEXT UNIQUE,
  actor_uri      TEXT NOT NULL,
  actor_handle   TEXT,
  actor_name     TEXT,
  actor_avatar   TEXT,
  title          TEXT,
  content        TEXT,
  media_json     TEXT,
  url            TEXT,
  -- the post this answers, when it is a reply inside the group
  in_reply_to    TEXT,
  -- 'shared' · 'waiting' · 'removed' · 'deleted' (by its author)
  state          TEXT NOT NULL DEFAULT 'shared',
  -- the boost (Announce) that passed it on, so it can be undone
  announce_id    TEXT,
  pinned         INTEGER NOT NULL DEFAULT 0,
  published_at   TEXT NOT NULL,
  last_activity  TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (group_id, object_uri)
);
CREATE INDEX IF NOT EXISTS group_posts_reply ON group_posts(group_id, in_reply_to);
`);

  // the author's own Create, kept so it can be passed on whole: Lemmy and other
  // forum apps only take a boost of an activity, not of a bare post
  if (!(db.prepare("PRAGMA table_info(group_posts)").all() as { name: string }[]).some((c) => c.name === "create_json")) {
    db.exec("ALTER TABLE group_posts ADD COLUMN create_json TEXT");
  }

  // addresses of groups that were closed: kept so nobody can reuse them (other
  // servers won't accept a new account at an address they were told is gone)
  db.exec(`
CREATE TABLE IF NOT EXISTS closed_groups (
  id         TEXT PRIMARY KEY,
  closed_at  TEXT NOT NULL
);
`);

  // who can read it: 'public' anyone · 'members' only members.
  // A members-only group sends private copies ("Lea wrote:") instead of boosts.
  if (!(db.prepare("PRAGMA table_info(groups)").all() as { name: string }[]).some((c) => c.name === "visibility")) {
    db.exec("ALTER TABLE groups ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'");
  }

  // a cover photo the owner uploaded: a media row id
  if (!(db.prepare("PRAGMA table_info(groups)").all() as { name: string }[]).some((c) => c.name === "cover_media_id")) {
    db.exec("ALTER TABLE groups ADD COLUMN cover_media_id TEXT");
  }
  // the paper picture the cover was made from (lib/events/paper.ts)
  if (!(db.prepare("PRAGMA table_info(groups)").all() as { name: string }[]).some((c) => c.name === "cover_paper")) {
    db.exec("ALTER TABLE groups ADD COLUMN cover_paper TEXT");
  }

  // when the group shared it: a post the host let through later
  // is new from then, for the emails to members who joined with one
  if (!(db.prepare("PRAGMA table_info(group_posts)").all() as { name: string }[]).some((c) => c.name === "shared_at")) {
    db.exec("ALTER TABLE group_posts ADD COLUMN shared_at TEXT");
    db.exec("UPDATE group_posts SET shared_at = created_at WHERE state = 'shared'");
  }

  // the language the group itself writes in (lib/group-words):
  // groups from before start in the one she writes in, like new ones
  if (!(db.prepare("PRAGMA table_info(groups)").all() as { name: string }[]).some((c) => c.name === "language")) {
    db.exec("ALTER TABLE groups ADD COLUMN language TEXT NOT NULL DEFAULT 'en'");
    db.prepare("UPDATE groups SET language = ?").run(toGroupLanguage(defaultPostLanguage()));
  }

  // answers to her in a members-only group were filed as direct
  // messages: they go to Activity, where Reply answers in the group
  if (!db.prepare("SELECT 1 FROM settings WHERE key = 'migrated_group_directs'").get()) {
    const rows = db.prepare("SELECT id, actor_uri, object_json FROM inbox_items WHERE direct = 1 AND object_json IS NOT NULL").all() as {
      id: string;
      actor_uri: string;
      object_json: string;
    }[];
    const move = db.prepare("UPDATE inbox_items SET direct = 0, is_mention = 1 WHERE id = ?");
    for (const r of rows) {
      let to: string[] = [];
      try {
        to = audienceOf(JSON.parse(r.object_json) as Record<string, unknown>);
      } catch {}
      if (isSentToGroup(to, r.actor_uri)) move.run(r.id);
    }
    db.prepare("INSERT INTO settings (key, value) VALUES ('migrated_group_directs', '1')").run();
  }
});

/**
 * Is a post for one of her groups? A post in a members-only group is
 * addressed to the group and whoever it answers, and to nobody else, so
 * without this it looks like a direct message to her. In a group she runs
 * only a member's post counts: a stranger can't skip Requests by naming it.
 */
export function isSentToGroup(addressing: string[], actorUri: string): boolean {
  const joined = db.prepare("SELECT 1 FROM following WHERE actor_uri = ? AND actor_type = 'Group' AND state = 'accepted'");
  const member = db.prepare("SELECT 1 FROM group_members WHERE group_id = ? AND actor_uri = ? AND state = 'member'");
  const own = `${config.origin}/users/`;
  return addressing.some((uri) => joined.get(uri) != null || (uri.startsWith(own) && member.get(uri.slice(own.length), actorUri) != null));
}

export type JoinMode = "open" | "approve";
export type GroupVisibility = "public" | "members";
export type PostMode = "members" | "owner";

export type Group = {
  id: string;
  name: string;
  summary: string;
  rules: string;
  join_mode: JoinMode;
  post_mode: PostMode;
  review_first_post: number;
  created_at: string;
  /** the cover photo's media row, or null (the lettered cover is shown) */
  cover_media_id: string | null;
  /** JSON of the paper picture (lib/events/paper.ts), when the cover is one */
  cover_paper: string | null;
  visibility: GroupVisibility;
  /** what the group itself writes in: the weekly issue, "Lea wrote:" */
  language: GroupLanguage;
};

/** Only members can read it: posts go out as private copies, the page shows no posts to visitors. */
export function isMembersOnly(group: Pick<Group, "visibility"> | null | undefined): boolean {
  return group?.visibility === "members";
}

export type MemberState = "member" | "pending" | "blocked";

export type GroupMember = {
  group_id: string;
  actor_uri: string;
  inbox_uri: string;
  shared_inbox: string | null;
  follow_activity: string | null;
  handle: string | null;
  name: string | null;
  avatar: string | null;
  state: MemberState;
  trusted: number;
  joined_at: string;
};

export type GroupPostState = "shared" | "waiting" | "removed" | "deleted";

export type GroupPost = {
  id: string;
  group_id: string;
  object_uri: string;
  local_id: string | null;
  actor_uri: string;
  actor_handle: string | null;
  actor_name: string | null;
  actor_avatar: string | null;
  title: string | null;
  content: string | null;
  media_json: string | null;
  url: string | null;
  in_reply_to: string | null;
  state: GroupPostState;
  announce_id: string | null;
  create_json: string | null;
  pinned: number;
  published_at: string;
  last_activity: string;
  /** when the group shared it; null while it waits */
  shared_at: string | null;
  created_at: string;
};

/**
 * Someone who joined with only an email (lib/groups-by-email). Their address
 * in the group is its page and "#member-…": there's no account behind it.
 */
export const isByEmail = (actorUri: string): boolean => isEmailMemberUri(actorUri);

/** Written by the host as the group: the group's own post, and no member's. */
export const isFromHost = (post: Pick<GroupPost, "local_id" | "actor_uri">): boolean => post.local_id != null && !isByEmail(post.actor_uri);

const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

/* ------------------------------------------------------------------ *
 * Groups
 * ------------------------------------------------------------------ */

/**
 * Groups are on her page and take new members. Off, they leave her page and
 * nobody new gets in; members stay and can keep talking.
 */
export const groupsOn = (): boolean => getSetting("groups_on") !== "0";
export const setGroupsOn = (on: boolean): void => setSetting("groups_on", on ? "1" : "0");

/** Addresses that would clash with the owner or with words people expect to mean something else. */
const RESERVED = new Set(["admin", "administrator", "root", "support", "help", "inbox", "outbox", "followers", "following", "groups", "users", "posts", "api", "www", "mail", "postmaster", "abuse", "security", "noreply", "no-reply", "publik"]);

/** A group address: 2–30 lowercase letters, digits, _ or -, starting with a letter or digit. */
export const GROUP_ID = /^[a-z0-9][a-z0-9_-]{1,29}$/;

export function groupIdProblem(id: string): "format" | "taken" | null {
  if (!GROUP_ID.test(id)) return "format";
  if (id === config.handle.toLowerCase() || RESERVED.has(id) || getGroup(id) || isClosedGroupId(id)) return "taken";
  return null;
}

export function listGroups(): Group[] {
  return (db.prepare("SELECT * FROM groups ORDER BY created_at").all() as unknown[]).map((r) => plain<Group>(r));
}

export function getGroup(id: string | null | undefined): Group | null {
  if (!id) return null;
  const row = db.prepare("SELECT * FROM groups WHERE id = ?").get(id);
  return row ? plain<Group>(row) : null;
}

export function isGroupId(id: string | null | undefined): boolean {
  return getGroup(id) != null;
}

export function createGroup(g: { id: string; name: string; summary?: string; rules?: string; visibility?: GroupVisibility }): Group {
  const members = g.visibility === "members";
  // members only means the host lets each person in
  db.prepare("INSERT INTO groups (id, name, summary, rules, visibility, join_mode, language) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    g.id,
    g.name,
    g.summary ?? "",
    g.rules ?? "",
    members ? "members" : "public",
    members ? "approve" : "open",
    toGroupLanguage(defaultPostLanguage()),
  );
  return getGroup(g.id)!;
}

export function updateGroup(
  id: string,
  g: { name: string; summary: string; rules: string; join_mode: JoinMode; post_mode: PostMode; review_first_post: boolean; visibility?: GroupVisibility; language?: GroupLanguage },
): void {
  const before = getGroup(id);
  const visibility = g.visibility ?? before?.visibility ?? "public";
  db.prepare(
    "UPDATE groups SET name = ?, summary = ?, rules = ?, join_mode = ?, post_mode = ?, review_first_post = ?, visibility = ?, language = ? WHERE id = ?",
  ).run(g.name, g.summary, g.rules, visibility === "members" ? "approve" : g.join_mode, g.post_mode, g.review_first_post ? 1 : 0, visibility, g.language ?? before?.language ?? "en", id);
}

/** The cover photo's address and type, or null. */
export function groupCover(group: Pick<Group, "cover_media_id">): { url: string; mime: string } | null {
  if (!group.cover_media_id) return null;
  const row = db.prepare("SELECT path, mime FROM media WHERE id = ?").get(group.cover_media_id) as { path: string; mime: string } | undefined;
  return row ? { url: row.path, mime: row.mime } : null;
}

/**
 * Set or clear the cover. Returns the media row it replaced, which the
 * caller deletes once the new one is in place (a live cover can't be).
 */
export function setGroupCover(id: string, mediaId: string | null, paper: Paper | null = null): string | null {
  const prev = (db.prepare("SELECT cover_media_id FROM groups WHERE id = ?").get(id) as { cover_media_id: string | null } | undefined)?.cover_media_id ?? null;
  db.prepare("UPDATE groups SET cover_media_id = ?, cover_paper = ? WHERE id = ?").run(mediaId, mediaId && paper && JSON.stringify(paper), id);
  return prev && prev !== mediaId ? prev : null;
}

/** Closing a group drops its members and its list of shared posts; the posts themselves stay with their authors. */
/**
 * Close a group: its members, posts and settings go, and the address is kept
 * aside. Its keys stay, so the Delete telling servers it's gone can still be
 * signed while it waits in the delivery queue.
 */
export function deleteGroup(id: string): string | null {
  const cover = setGroupCover(id, null);
  db.prepare("DELETE FROM group_posts WHERE group_id = ?").run(id);
  db.prepare("DELETE FROM group_members WHERE group_id = ?").run(id);
  db.prepare("DELETE FROM groups WHERE id = ?").run(id);
  db.prepare("INSERT OR IGNORE INTO closed_groups (id, closed_at) VALUES (?, ?)").run(id, new Date().toISOString());
  return cover;
}

export function isClosedGroupId(id: string | null | undefined): boolean {
  if (!id) return false;
  return db.prepare("SELECT 1 FROM closed_groups WHERE id = ?").get(id) != null;
}

export function closedGroupAt(id: string): string | null {
  const row = db.prepare("SELECT closed_at FROM closed_groups WHERE id = ?").get(id) as { closed_at: string } | undefined;
  return row?.closed_at ?? null;
}

/* ------------------------------------------------------------------ *
 * Members
 * ------------------------------------------------------------------ */

export function getMember(groupId: string, actorUri: string): GroupMember | null {
  const row = db.prepare("SELECT * FROM group_members WHERE group_id = ? AND actor_uri = ?").get(groupId, actorUri);
  return row ? plain<GroupMember>(row) : null;
}

export function listMembers(groupId: string, state?: MemberState): GroupMember[] {
  const rows = state
    ? db.prepare("SELECT * FROM group_members WHERE group_id = ? AND state = ? ORDER BY joined_at DESC").all(groupId, state)
    : db.prepare("SELECT * FROM group_members WHERE group_id = ? ORDER BY joined_at DESC").all(groupId);
  return (rows as unknown[]).map((r) => plain<GroupMember>(r));
}

export function countMembers(groupId: string): number {
  return Number(
    (db.prepare("SELECT COUNT(*) AS n FROM group_members WHERE group_id = ? AND state = 'member'").get(groupId) as { n: number }).n,
  );
}

/** Record a join (or a request to join). A blocked person stays blocked. */
export function upsertMember(m: Omit<GroupMember, "joined_at" | "trusted">): void {
  db.prepare(
    `INSERT INTO group_members (group_id, actor_uri, inbox_uri, shared_inbox, follow_activity, handle, name, avatar, state)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(group_id, actor_uri) DO UPDATE SET
       inbox_uri = excluded.inbox_uri, shared_inbox = excluded.shared_inbox,
       follow_activity = excluded.follow_activity, handle = excluded.handle,
       name = excluded.name, avatar = excluded.avatar,
       state = CASE WHEN group_members.state = 'blocked' THEN 'blocked' ELSE excluded.state END`,
  ).run(m.group_id, m.actor_uri, m.inbox_uri, m.shared_inbox, m.follow_activity, m.handle, m.name, m.avatar, m.state);
}

export function setMemberState(groupId: string, actorUri: string, state: MemberState): void {
  db.prepare("UPDATE group_members SET state = ? WHERE group_id = ? AND actor_uri = ?").run(state, groupId, actorUri);
}

export function trustMember(groupId: string, actorUri: string): void {
  db.prepare("UPDATE group_members SET trusted = 1 WHERE group_id = ? AND actor_uri = ?").run(groupId, actorUri);
}

export function removeMember(groupId: string, actorUri: string): void {
  db.prepare("DELETE FROM group_members WHERE group_id = ? AND actor_uri = ? AND state != 'blocked'").run(groupId, actorUri);
}

/** A leave that only names the Follow by its id: find who it was. Returns the group, if any. */
export function removeMemberByFollow(actorUri: string, followId: string): string | null {
  const row = db
    .prepare("SELECT group_id FROM group_members WHERE actor_uri = ? AND follow_activity = ? AND state != 'blocked'")
    .get(actorUri, followId) as { group_id: string } | undefined;
  if (!row) return null;
  removeMember(row.group_id, actorUri);
  return row.group_id;
}

/**
 * An account that is gone (deleted, or its server answers "gone"): out of
 * every group, so nothing more is sent to it. Blocks stay, in case it returns.
 * With inboxUri, only when that inbox is the account's own, not its server's
 * shared one. Returns the groups it left.
 */
export function removeGoneMember(actorUri: string, inboxUri?: string): string[] {
  const rows = (
    inboxUri
      ? db.prepare("SELECT group_id FROM group_members WHERE actor_uri = ? AND inbox_uri = ? AND state != 'blocked'").all(actorUri, inboxUri)
      : db.prepare("SELECT group_id FROM group_members WHERE actor_uri = ? AND state != 'blocked'").all(actorUri)
  ) as { group_id: string }[];
  for (const r of rows) removeMember(r.group_id, actorUri);
  return rows.map((r) => r.group_id);
}

/** Can this person's post go into the group, and does it wait for the owner first? */
export function postDecision(group: Group, actorUri: string, isReply = false): "share" | "wait" | "refuse" {
  // an announcement channel takes no new posts from members, but they can still reply
  if (group.post_mode !== "members" && !isReply) return "refuse";
  const member = getMember(group.id, actorUri);
  if (!member || member.state !== "member") return "refuse";
  if (group.review_first_post && !member.trusted) return "wait";
  return "share";
}

/* ------------------------------------------------------------------ *
 * Posts
 * ------------------------------------------------------------------ */

export function getGroupPost(groupId: string, objectUri: string): GroupPost | null {
  const row = db.prepare("SELECT * FROM group_posts WHERE group_id = ? AND object_uri = ?").get(groupId, objectUri);
  return row ? plain<GroupPost>(row) : null;
}

export function getGroupPostById(id: string): GroupPost | null {
  const row = db.prepare("SELECT * FROM group_posts WHERE id = ?").get(id);
  return row ? plain<GroupPost>(row) : null;
}

/** The group's own post served at /posts/{localId}. */
export function getGroupPostByLocalId(localId: string): GroupPost | null {
  const row = db.prepare("SELECT * FROM group_posts WHERE local_id = ?").get(localId);
  return row ? plain<GroupPost>(row) : null;
}

/** Every group that holds this object (a post can be shared in more than one). */
export function groupPostsForObject(objectUri: string): GroupPost[] {
  return (db.prepare("SELECT * FROM group_posts WHERE object_uri = ?").all(objectUri) as unknown[]).map((r) => plain<GroupPost>(r));
}

export function insertGroupPost(p: {
  groupId: string;
  objectUri: string;
  localId?: string | null;
  actorUri: string;
  actorHandle?: string | null;
  actorName?: string | null;
  actorAvatar?: string | null;
  title?: string | null;
  content?: string | null;
  mediaJson?: string | null;
  url?: string | null;
  inReplyTo?: string | null;
  state: GroupPostState;
  publishedAt?: string | null;
  createJson?: string | null;
}): { post: GroupPost; created: boolean } {
  const now = new Date().toISOString();
  const id = newId();
  const result = db.prepare(
    `INSERT INTO group_posts (id, group_id, object_uri, local_id, actor_uri, actor_handle, actor_name, actor_avatar,
       title, content, media_json, url, in_reply_to, state, published_at, last_activity, create_json, shared_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(group_id, object_uri) DO NOTHING`,
  ).run(
    id,
    p.groupId,
    p.objectUri,
    p.localId ?? null,
    p.actorUri,
    p.actorHandle ?? null,
    p.actorName ?? null,
    p.actorAvatar ?? null,
    p.title ?? null,
    p.content ?? null,
    p.mediaJson ?? null,
    p.url ?? null,
    p.inReplyTo ?? null,
    p.state,
    p.publishedAt ?? now,
    now,
    p.createJson ?? null,
    p.state === "shared" ? now : null,
  );
  // two deliveries of the same post can arrive at once: only the first one counts
  const created = Number(result.changes) > 0;
  // a reply keeps its thread near the top of the group page
  if (created && p.inReplyTo && p.state === "shared") touchThread(p.groupId, p.inReplyTo, now);
  return { post: getGroupPost(p.groupId, p.objectUri)!, created };
}

/** Walk up to the thread's first post and move its last activity forward. */
function touchThread(groupId: string, objectUri: string, at: string): void {
  let uri: string | null = objectUri;
  for (let depth = 0; uri && depth < 20; depth++) {
    const row = db.prepare("SELECT in_reply_to FROM group_posts WHERE group_id = ? AND object_uri = ?").get(groupId, uri) as
      | { in_reply_to: string | null }
      | undefined;
    if (!row) return;
    db.prepare("UPDATE group_posts SET last_activity = ? WHERE group_id = ? AND object_uri = ?").run(at, groupId, uri);
    uri = row.in_reply_to;
  }
}

export function setGroupPostState(id: string, state: GroupPostState): void {
  db.prepare("UPDATE group_posts SET state = ? WHERE id = ?").run(state, id);
  if (state === "shared") {
    db.prepare("UPDATE group_posts SET shared_at = ? WHERE id = ?").run(new Date().toISOString(), id);
    const post = getGroupPostById(id);
    if (post?.in_reply_to) touchThread(post.group_id, post.in_reply_to, new Date().toISOString());
  }
}

export function setAnnounceId(id: string, announceId: string): void {
  db.prepare("UPDATE group_posts SET announce_id = ? WHERE id = ?").run(announceId, id);
}

export function setPinned(id: string, pinned: boolean): void {
  db.prepare("UPDATE group_posts SET pinned = ? WHERE id = ?").run(pinned ? 1 : 0, id);
}

/** An author's edit: refresh the text copy the group page shows. */
export function updateGroupPostCopy(objectUri: string, actorUri: string, copy: { title: string | null; content: string | null; mediaJson: string | null }): void {
  db.prepare("UPDATE group_posts SET title = ?, content = ?, media_json = ? WHERE object_uri = ? AND actor_uri = ?").run(
    copy.title,
    copy.content,
    copy.mediaJson,
    objectUri,
    actorUri,
  );
}

/** Threads for the group page: first posts, pinned first, then newest activity. */
export function listThreads(groupId: string, limit = 50): (GroupPost & { replies: number })[] {
  return (
    db
      .prepare(
        `SELECT p.*, (SELECT COUNT(*) FROM group_posts r WHERE r.group_id = p.group_id AND r.in_reply_to = p.object_uri AND r.state = 'shared') AS replies
         FROM group_posts p
         WHERE p.group_id = ? AND p.state = 'shared' AND p.in_reply_to IS NULL
         ORDER BY p.pinned DESC, p.last_activity DESC LIMIT ?`,
      )
      .all(groupId, limit) as unknown[]
  ).map((r) => plain<GroupPost & { replies: number }>(r));
}

/** A thread's replies, oldest first, at any depth (each row says what it answers). */
export function listReplies(groupId: string, rootUri: string): GroupPost[] {
  const out: GroupPost[] = [];
  let frontier = [rootUri];
  for (let depth = 0; frontier.length > 0 && depth < 10; depth++) {
    const marks = frontier.map(() => "?").join(",");
    const rows = (
      db
        .prepare(`SELECT * FROM group_posts WHERE group_id = ? AND state = 'shared' AND in_reply_to IN (${marks}) ORDER BY published_at`)
        .all(groupId, ...frontier) as unknown[]
    ).map((r) => plain<GroupPost>(r));
    out.push(...rows);
    frontier = rows.map((r) => r.object_uri);
  }
  return out.sort((a, b) => a.published_at.localeCompare(b.published_at));
}

export function listGroupPosts(groupId: string, state: GroupPostState, limit = 100): GroupPost[] {
  return (
    db
      .prepare("SELECT * FROM group_posts WHERE group_id = ? AND state = ? ORDER BY created_at DESC LIMIT ?")
      .all(groupId, state, limit) as unknown[]
  ).map((r) => plain<GroupPost>(r));
}

/** New conversations (not replies) in the last 30 days: the group's writing tally. */
export function conversationsThisMonth(groupId: string, now = Date.now()): number {
  const since = new Date(now - 30 * 86_400_000).toISOString();
  return Number(
    (
      db
        .prepare("SELECT COUNT(*) AS n FROM group_posts WHERE group_id = ? AND state = 'shared' AND in_reply_to IS NULL AND created_at >= ?")
        .get(groupId, since) as { n: number }
    ).n,
  );
}

/** How alive a group is, said in words (no counts): "active today", "active this week". */
export function groupActivity(groupId: string, now = Date.now()): string | null {
  const row = db
    .prepare("SELECT MAX(last_activity) AS at FROM group_posts WHERE group_id = ? AND state = 'shared'")
    .get(groupId) as { at: string | null } | undefined;
  if (!row?.at) return null;
  const days = (now - Date.parse(row.at)) / 86_400_000;
  if (days < 1) return "active today";
  if (days < 2) return "active yesterday";
  if (days < 7) return "active this week";
  if (days < 31) return "active this month";
  return null;
}

export function countWaiting(groupId: string): number {
  return Number(
    (db.prepare("SELECT COUNT(*) AS n FROM group_posts WHERE group_id = ? AND state = 'waiting'").get(groupId) as { n: number }).n,
  );
}

/** The group's address as people type it. */
export function groupHandle(id: string): string {
  return `@${id}@${config.origin.replace(/^https?:\/\//, "")}`;
}

/** The group she runs that a /people address names, by its handle or its actor address. */
export function ownGroupAt(target: string): string | null {
  const t = normalizeTarget(target);
  return t ? (listGroups().find((g) => t === groupHandle(g.id) || t === `${config.origin}/users/${g.id}`)?.id ?? null) : null;
}

/** Local ids of the group's own posts start with "g", so they never meet her post ids. */
export function newGroupLocalId(): string {
  return `g${newId()}`;
}
