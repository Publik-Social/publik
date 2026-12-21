/**
 * Direct messages she sends: replies to a DM in her inbox. They live in
 * their own table (direct_sent), never in posts, so nothing that lists her
 * posts (her page, the feed, RSS, the outbox, counts) can ever show one.
 * Federation builds them as a Note addressed to the other person only
 * (federation/index.ts: buildDirectNote, deliverDirect).
 */
import { db, newId } from "@/db/client";

export const DIRECT_MAX = 5000;

export type DirectSent = {
  id: string;
  to_actor: string;
  to_handle: string | null;
  in_reply_to: string | null;
  body: string;
  created_at: string;
  delivery_state: "pending" | "ok" | "failed";
};

function rowOf(r: Record<string, unknown>): DirectSent {
  const state = String(r.delivery_state);
  return {
    id: String(r.id),
    to_actor: String(r.to_actor),
    to_handle: r.to_handle == null ? null : String(r.to_handle),
    in_reply_to: r.in_reply_to == null ? null : String(r.in_reply_to),
    body: String(r.body),
    created_at: String(r.created_at),
    delivery_state: state === "ok" || state === "failed" ? state : "pending",
  };
}

export type PrepareDirectResult =
  | { ok: true; id: string }
  | { ok: false; error: "empty" | "too-long" | "unknown-message" };

/** Store her answer to the direct message inbox_items.id = itemId (not yet delivered). */
export function prepareDirectReply(itemId: string, text: string): PrepareDirectResult {
  const body = text.trim();
  if (!body) return { ok: false, error: "empty" };
  if (body.length > DIRECT_MAX) return { ok: false, error: "too-long" };
  // only an actual direct message can be answered privately
  const item = db
    .prepare("SELECT actor_uri, actor_handle, object_uri FROM inbox_items WHERE id = ? AND direct = 1")
    .get(itemId) as { actor_uri: string; actor_handle: string | null; object_uri: string | null } | undefined;
  if (!item || !/^https?:\/\//.test(item.actor_uri)) return { ok: false, error: "unknown-message" };
  const id = newId();
  db.prepare("INSERT INTO direct_sent (id, to_actor, to_handle, in_reply_to, body) VALUES (?, ?, ?, ?, ?)").run(
    id,
    item.actor_uri,
    item.actor_handle && /^@[^@]+@[^@]+$/.test(item.actor_handle) ? item.actor_handle : null,
    item.object_uri,
    body,
  );
  return { ok: true, id };
}

export function getDirectSent(id: string): DirectSent | null {
  const r = db.prepare("SELECT * FROM direct_sent WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? rowOf(r) : null;
}

export function listDirectSent(): DirectSent[] {
  return (db.prepare("SELECT * FROM direct_sent ORDER BY created_at ASC").all() as Record<string, unknown>[]).map(rowOf);
}

export function markDirectDelivery(id: string, state: "ok" | "failed"): void {
  db.prepare("UPDATE direct_sent SET delivery_state = ? WHERE id = ?").run(state, id);
}

/** Answering someone reads their messages (and only theirs). */
export function markConversationRead(actorUri: string): void {
  db.prepare(
    "UPDATE inbox_items SET read_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE read_at IS NULL AND direct = 1 AND actor_uri = ?",
  ).run(actorUri);
}

/** One message in a conversation: theirs (an inbox item) or hers (direct_sent). */
export type ConversationMessage =
  | {
      from: "them";
      id: string;
      at: string;
      body: string | null;
      summary: string | null;
      objectUri: string | null;
      unread: boolean;
    }
  | { from: "me"; id: string; at: string; body: string; state: DirectSent["delivery_state"] };

export type Conversation = {
  actorUri: string;
  name: string | null;
  handle: string | null;
  avatar: string | null;
  /** oldest first */
  messages: ConversationMessage[];
  unread: number;
  /** the inbox item an answer replies to: their newest message */
  replyToItemId: string;
  lastAt: string;
};

/** Her direct messages grouped by person, newest conversation first. */
export function listConversations(): Conversation[] {
  const received = db
    .prepare(
      `SELECT id, actor_uri, actor_name, actor_handle, actor_avatar, object_uri, summary, content, read_at,
              COALESCE(occurred_at, created_at) AS at
         FROM inbox_items WHERE direct = 1 AND actor_uri NOT IN (SELECT actor_uri FROM muted_people) ORDER BY at ASC`,
    )
    .all() as {
    id: string;
    actor_uri: string;
    actor_name: string | null;
    actor_handle: string | null;
    actor_avatar: string | null;
    object_uri: string | null;
    summary: string | null;
    content: string | null;
    read_at: string | null;
    at: string;
  }[];
  const byActor = new Map<string, Conversation>();
  for (const r of received) {
    let c = byActor.get(r.actor_uri);
    if (!c) {
      c = { actorUri: r.actor_uri, name: null, handle: null, avatar: null, messages: [], unread: 0, replyToItemId: r.id, lastAt: r.at };
      byActor.set(r.actor_uri, c);
    }
    // the newest known name and picture win
    c.name = r.actor_name ?? c.name;
    c.handle = r.actor_handle ?? c.handle;
    c.avatar = r.actor_avatar ?? c.avatar;
    c.replyToItemId = r.id;
    c.messages.push({
      from: "them",
      id: r.id,
      at: r.at,
      body: r.content,
      summary: r.summary,
      objectUri: r.object_uri,
      unread: r.read_at == null,
    });
    if (r.read_at == null) c.unread++;
  }
  for (const m of listDirectSent()) {
    const c = byActor.get(m.to_actor);
    if (!c) continue; // she only ever answers someone who wrote first
    c.messages.push({ from: "me", id: m.id, at: m.created_at, body: m.body, state: m.delivery_state });
  }
  for (const c of byActor.values()) {
    c.messages.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    c.lastAt = c.messages[c.messages.length - 1].at;
  }
  return [...byActor.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0));
}
