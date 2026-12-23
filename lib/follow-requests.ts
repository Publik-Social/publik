/**
 * Approve followers (Mastodon's "locked" account). When it's on, a Follow
 * waits in follow_requests until she accepts or declines it; `followers`
 * stays exactly "who receives her posts" and is only written on accept.
 *
 * Delivery is injected (FollowReplyDeps) so this is testable without the
 * network; federation/index.ts provides the real Accept/Reject sender.
 */
import { db } from "@/db/client";
import { getSetting, setSetting } from "@/lib/settings";

export const LOCKED_KEY = "profile_locked";

/** Approval is on (her "Approve new followers" switch). */
export function isLocked(): boolean {
  return approvalSwitch();
}

/** The "Approve new followers" switch.
 * On unless she turned it off (2026-12-20: reviewing followers is the default). */
export function approvalSwitch(): boolean {
  return getSetting(LOCKED_KEY) !== "0";
}

export function setLocked(locked: boolean): void {
  setSetting(LOCKED_KEY, locked ? "1" : "0");
}

export type FollowRequest = {
  actor_uri: string;
  inbox_uri: string;
  shared_inbox: string | null;
  /** the Follow activity id — Accept/Reject must name it */
  follow_activity: string;
  handle: string | null;
  name: string | null;
  avatar: string | null;
  created_at: string;
};

export function recordFollowRequest(r: Omit<FollowRequest, "created_at">): void {
  db.prepare(
    `INSERT INTO follow_requests (actor_uri, inbox_uri, shared_inbox, follow_activity, handle, name, avatar)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(actor_uri) DO UPDATE SET
       inbox_uri = excluded.inbox_uri, shared_inbox = excluded.shared_inbox,
       follow_activity = excluded.follow_activity, handle = excluded.handle,
       name = excluded.name, avatar = excluded.avatar`,
  ).run(r.actor_uri, r.inbox_uri, r.shared_inbox, r.follow_activity, r.handle, r.name, r.avatar);
}

export function listFollowRequests(): FollowRequest[] {
  return (
    db.prepare("SELECT * FROM follow_requests ORDER BY created_at DESC").all() as unknown as FollowRequest[]
  ).map((r) => ({ ...r }));
}

export function countFollowRequests(): number {
  return Number((db.prepare("SELECT COUNT(*) AS n FROM follow_requests").get() as { n: number }).n);
}

/** An Undo(Follow) while still waiting: just forget the request. */
export function dropFollowRequest(actorUri: string): boolean {
  return db.prepare("DELETE FROM follow_requests WHERE actor_uri = ?").run(actorUri).changes > 0;
}

export function addFollower(f: {
  actor_uri: string;
  inbox_uri: string;
  shared_inbox: string | null;
  follow_activity: string;
  handle?: string | null;
  name?: string | null;
  avatar?: string | null;
}): void {
  db.prepare(
    `INSERT INTO followers (follower_uri, inbox_uri, shared_inbox, follow_activity, handle, name, avatar)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(follower_uri) DO UPDATE SET
       inbox_uri = excluded.inbox_uri, shared_inbox = excluded.shared_inbox,
       follow_activity = excluded.follow_activity,
       handle = COALESCE(excluded.handle, followers.handle),
       name = COALESCE(excluded.name, followers.name),
       avatar = COALESCE(excluded.avatar, followers.avatar)`,
  ).run(f.actor_uri, f.inbox_uri, f.shared_inbox, f.follow_activity, f.handle ?? null, f.name ?? null, f.avatar ?? null);
}

/**
 * "X followed you" in Activity: one row per person, however often they
 * follow again. `seen` when she made it happen herself (accepting a request).
 */
export function recordNewFollower(
  f: { actor_uri: string; follow_activity: string; handle?: string | null; name?: string | null; avatar?: string | null },
  seen = false,
): void {
  db.prepare(
    `INSERT INTO inbox_items (id, activity_type, activity_id, actor_uri, actor_name, actor_avatar, actor_handle, occurred_at, read_at)
     VALUES (?, 'Follow', ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'), CASE WHEN ? THEN strftime('%Y-%m-%dT%H:%M:%SZ','now') END)
     ON CONFLICT(id) DO UPDATE SET
       activity_id = excluded.activity_id,
       actor_name = COALESCE(excluded.actor_name, inbox_items.actor_name),
       actor_avatar = COALESCE(excluded.actor_avatar, inbox_items.actor_avatar),
       actor_handle = COALESCE(excluded.actor_handle, inbox_items.actor_handle)`,
  ).run(`Follow:${f.actor_uri}`, f.follow_activity, f.actor_uri, f.name ?? null, f.avatar ?? null, f.handle ?? null, seen ? 1 : 0);
}

/** They unfollowed: the "followed you" row goes too. */
export function forgetNewFollower(actorUri: string): void {
  db.prepare("DELETE FROM inbox_items WHERE activity_type = 'Follow' AND actor_uri = ?").run(actorUri);
}

export type FollowReplyDeps = {
  /** send Accept or Reject of `req.follow_activity` to the requester */
  reply: (kind: "accept" | "reject", req: FollowRequest) => Promise<void>;
};

/**
 * Accept: they become a follower (and get her followers-only posts and
 * stories from now on). Decline: a Reject, and the request is gone. The
 * reply is sent first; if delivery throws, nothing changes and she can retry.
 */
export async function decideFollowRequest(
  actorUri: string,
  decision: "accept" | "reject",
  deps: FollowReplyDeps,
): Promise<boolean> {
  const req = listFollowRequests().find((r) => r.actor_uri === actorUri);
  if (!req) return false;
  await deps.reply(decision, req);
  if (decision === "accept") {
    addFollower(req);
    recordNewFollower(req, true);
  }
  dropFollowRequest(actorUri);
  return true;
}

/** Turning approval off accepts everyone who was waiting (as Mastodon does); `since` leaves out who asked before. */
export async function acceptAllFollowRequests(deps: FollowReplyDeps, since = ""): Promise<number> {
  let n = 0;
  for (const req of listFollowRequests()) {
    if (req.created_at < since) continue;
    try {
      if (await decideFollowRequest(req.actor_uri, "accept", deps)) n++;
    } catch (error) {
      console.error("[follow-requests] accept failed, left waiting:", req.actor_uri, error);
    }
  }
  return n;
}
