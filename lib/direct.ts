/**
 * Direct messages she sends: answers, and conversations she starts
 * (2026-12-22). They live in their own table (direct_sent), never in posts, so nothing that lists her
 * posts (her page, the feed, RSS, the outbox, counts) can ever show one.
 * Federation builds them as a Note addressed to the other person only
 * (federation/index.ts: buildDirectNote, deliverDirect).
 */
import { db, newId, transaction } from "@/db/client";
import { audienceOf } from "@/lib/addressing";
import { mediaFromJson, type ExtractedMedia } from "@/lib/attachments";
import { config } from "@/lib/config";
import { noDirectReason } from "@/lib/direct-reach";
import { deleteDirectMedia } from "@/lib/media";
import { warningOf } from "@/lib/sensitive";
import { profileMediaIds } from "@/lib/settings";

export const DIRECT_MAX = 5000;
/** Mastodon shows four, and drops the rest */
export const DIRECT_PHOTOS_MAX = 4;

/** A photo she uploaded for a message (POST /api/media), with its description and size. */
export type DirectPhoto = { id: string; alt?: string | null; width?: number | null; height?: number | null };

export type DirectSentMedia = { id: string; path: string; mime: string; alt_text: string | null; width: number | null; height: number | null };

export type DirectSent = {
  id: string;
  to_actor: string;
  to_handle: string | null;
  to_name: string | null;
  to_avatar: string | null;
  in_reply_to: string | null;
  body: string;
  created_at: string;
  delivery_state: "pending" | "ok" | "failed";
  media: DirectSentMedia[];
};

const photosOf = (id: string) =>
  (db.prepare("SELECT id, path, mime, alt_text, width, height FROM media WHERE direct_id = ? ORDER BY position").all(id) as DirectSentMedia[]).map((m) => ({ ...m }));

function rowOf(r: Record<string, unknown>): DirectSent {
  const state = String(r.delivery_state);
  return {
    id: String(r.id),
    to_actor: String(r.to_actor),
    to_handle: r.to_handle == null ? null : String(r.to_handle),
    to_name: r.to_name == null ? null : String(r.to_name),
    to_avatar: r.to_avatar == null ? null : String(r.to_avatar),
    in_reply_to: r.in_reply_to == null ? null : String(r.in_reply_to),
    body: String(r.body),
    created_at: String(r.created_at),
    delivery_state: state === "ok" || state === "failed" ? state : "pending",
    media: photosOf(String(r.id)),
  };
}

export type PrepareDirectResult =
  | { ok: true; id: string }
  | { ok: false; error: "empty" | "too-long" | "photos" | "unknown-message" | "unknown-person" | "hidden" | "unreachable" };

type Recipient = { actorUri: string; handle: string | null; name: string | null; avatar: string | null };

function store(to: Recipient, inReplyTo: string | null, text: string, photos: DirectPhoto[]): PrepareDirectResult {
  const body = text.trim();
  if (!body && photos.length === 0) return { ok: false, error: "empty" };
  if (body.length > DIRECT_MAX) return { ok: false, error: "too-long" };
  // her portrait and covers have no post either, and must outlive a message
  const taken = new Set(profileMediaIds());
  if (photos.length > DIRECT_PHOTOS_MAX || photos.some((p) => taken.has(p.id))) return { ok: false, error: "photos" };
  const id = newId();
  const attach = db.prepare(
    `UPDATE media SET direct_id = ?, position = ?, alt_text = ?, width = ?, height = ?
      WHERE id = ? AND media_type = 'image' AND post_id IS NULL AND direct_id IS NULL`,
  );
  const insert = db.prepare("INSERT INTO direct_sent (id, to_actor, to_handle, to_name, to_avatar, in_reply_to, body) VALUES (?, ?, ?, ?, ?, ?, ?)");
  try {
    transaction(() => {
      insert.run(id, to.actorUri, to.handle && /^@[^@]+@[^@]+$/.test(to.handle) ? to.handle : null, to.name, to.avatar, inReplyTo, body);
      photos.forEach((p, i) => {
        const done = attach.run(id, i + 1, p.alt?.trim().slice(0, 1500) || null, p.width ?? null, p.height ?? null, p.id);
        if (Number(done.changes) !== 1) throw new Error("photo gone");
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "photo gone") return { ok: false, error: "photos" };
    throw error;
  }
  return { ok: true, id };
}

/** Store her answer to the direct message inbox_items.id = itemId (not yet delivered). */
export function prepareDirectReply(itemId: string, text: string, photos: DirectPhoto[] = []): PrepareDirectResult {
  // only an actual direct message can be answered privately
  const item = db
    .prepare("SELECT actor_uri, actor_handle, actor_name, actor_avatar, object_uri FROM inbox_items WHERE id = ? AND direct = 1")
    .get(itemId) as
    | { actor_uri: string; actor_handle: string | null; actor_name: string | null; actor_avatar: string | null; object_uri: string | null }
    | undefined;
  if (!item || !/^https?:\/\//.test(item.actor_uri)) return { ok: false, error: "unknown-message" };
  return store(
    { actorUri: item.actor_uri, handle: item.actor_handle, name: item.actor_name, avatar: item.actor_avatar },
    item.object_uri,
    text,
    photos,
  );
}

/**
 * Store a message to someone (not yet delivered): an answer to their newest
 * one, or the start of a conversation. Someone new must have a profile she
 * has opened (it is fetched when she picks them), so an address from the
 * browser is never trusted.
 */
export function prepareDirectTo(actorUri: string, text: string, photos: DirectPhoto[] = []): PrepareDirectResult {
  if (noDirectReason(actorUri)) return { ok: false, error: "unreachable" };
  if (db.prepare("SELECT 1 FROM muted_people WHERE actor_uri = ?").get(actorUri)) return { ok: false, error: "hidden" };
  const theirs = db
    .prepare("SELECT id FROM inbox_items WHERE direct = 1 AND actor_uri = ? ORDER BY COALESCE(occurred_at, created_at) DESC LIMIT 1")
    .get(actorUri) as { id: string } | undefined;
  if (theirs) return prepareDirectReply(theirs.id, text, photos);
  const mine = db
    .prepare("SELECT to_handle, to_name, to_avatar FROM direct_sent WHERE to_actor = ? ORDER BY created_at DESC LIMIT 1")
    .get(actorUri) as { to_handle: string | null; to_name: string | null; to_avatar: string | null } | undefined;
  if (mine) return store({ actorUri, handle: mine.to_handle, name: mine.to_name, avatar: mine.to_avatar }, null, text, photos);
  const row = db.prepare("SELECT profile_json FROM remote_actors WHERE actor_uri = ?").get(actorUri) as { profile_json: string } | undefined;
  if (!row) return { ok: false, error: "unknown-person" };
  const p = JSON.parse(row.profile_json) as { handle: string; name: string; avatar: string | null };
  return store({ actorUri, handle: p.handle, name: p.name, avatar: p.avatar }, null, text, photos);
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

/**
 * SQL: the sender (actor_uri) is someone whose messages go straight into
 * Messages. She follows them, has written to them, or accepted them.
 * Anyone else waits in Requests, outside the unread count.
 */
export const DIRECT_KNOWN = `(actor_uri IN (SELECT actor_uri FROM following)
  OR actor_uri IN (SELECT to_actor FROM direct_sent)
  OR actor_uri IN (SELECT actor_uri FROM direct_accepted))`;

/** Let this person's messages into Messages. */
export function acceptDirect(actorUri: string): void {
  db.prepare("INSERT OR IGNORE INTO direct_accepted (actor_uri) VALUES (?)").run(actorUri);
}

/**
 * A message arrived: a conversation with someone known stays in Messages,
 * even if she stops following them later.
 */
export function keepIfKnown(actorUri: string): void {
  db.prepare(`INSERT OR IGNORE INTO direct_accepted (actor_uri) SELECT actor_uri FROM (SELECT ? AS actor_uri) WHERE ${DIRECT_KNOWN}`).run(actorUri);
}

/** Delete a request's messages here. Only a request: a conversation in Messages is never touched. */
export function deleteDirectRequest(actorUri: string): void {
  db.prepare(`DELETE FROM inbox_items WHERE direct = 1 AND actor_uri = ? AND NOT ${DIRECT_KNOWN}`).run(actorUri);
}

/** Hers to one person, oldest first. */
export function listDirectSentTo(actorUri: string): DirectSent[] {
  return (db.prepare("SELECT * FROM direct_sent WHERE to_actor = ? ORDER BY created_at ASC").all(actorUri) as Record<string, unknown>[]).map(rowOf);
}

/**
 * Delete one of her messages here, with its photos. They stay someone she
 * knows: deleting must not send their next message to Requests.
 */
export function deleteDirectSent(message: DirectSent): void {
  keepIfKnown(message.to_actor);
  deleteDirectMedia(message.id);
  db.prepare("DELETE FROM direct_sent WHERE id = ?").run(message.id);
}

/** Delete a message she received. Only here: it is theirs. */
export function deleteDirectReceived(itemId: string): void {
  const row = db.prepare("SELECT actor_uri FROM inbox_items WHERE id = ? AND direct = 1").get(itemId) as { actor_uri: string } | undefined;
  if (!row) return;
  keepIfKnown(row.actor_uri);
  db.prepare("DELETE FROM inbox_items WHERE id = ? AND direct = 1").run(itemId);
}

/** Delete everything between her and one person here, up to what `sent` lists of hers. */
export function deleteConversation(actorUri: string, sent: DirectSent[]): void {
  keepIfKnown(actorUri);
  for (const message of sent) deleteDirectSent(message);
  db.prepare("DELETE FROM inbox_items WHERE direct = 1 AND actor_uri = ?").run(actorUri);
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
      /** the others it was also sent to; an answer goes to the sender only */
      others: string[];
      media: ExtractedMedia[];
      /** their content warning, when they marked it sensitive */
      warning: string | null;
    }
  | { from: "me"; id: string; at: string; body: string; state: DirectSent["delivery_state"]; media: DirectSentMedia[] };

export type Conversation = {
  actorUri: string;
  name: string | null;
  handle: string | null;
  avatar: string | null;
  /** oldest first */
  messages: ConversationMessage[];
  unread: number;
  /** the inbox item an answer replies to: their newest message, or null while they haven't written */
  replyToItemId: string | null;
  lastAt: string;
};

/** "Photo", "3 photos", "Video": what a message without words shows in the list. */
export function mediaLabel(media: ConversationMessage["media"]): string {
  if (media.length === 0) return "";
  const types = new Set(media.map((m) => ("type" in m ? m.type : "image")));
  const word = types.size > 1 ? "attachment" : types.has("video") ? "video" : types.has("audio") ? "sound" : "photo";
  return media.length > 1 ? `${media.length} ${word}s` : word[0].toUpperCase() + word.slice(1);
}

/** Who else a received message went to: "@bob@example.org", or their address when it carries no name. */
function othersIn(objectJson: string | null, sender: string): string[] {
  if (!objectJson) return [];
  try {
    const object = JSON.parse(objectJson) as Record<string, unknown>;
    const names = new Map<string, string>();
    for (const t of Array.isArray(object.tag) ? object.tag : object.tag ? [object.tag] : []) {
      const tag = t as { type?: unknown; href?: unknown; name?: unknown };
      if (tag?.type === "Mention" && typeof tag.href === "string" && typeof tag.name === "string") names.set(tag.href, tag.name);
    }
    const me = `${config.origin}/users/${config.handle}`;
    return [...new Set(audienceOf(object))].filter((uri) => uri !== sender && uri !== me).map((uri) => names.get(uri) ?? uri);
  } catch {
    return [];
  }
}

/** Her direct messages grouped by person, newest conversation first. Strangers are in listDirectRequests. */
export function listConversations(): Conversation[] {
  return conversationsWhere(DIRECT_KNOWN, true);
}

/** Messages from people she doesn't know yet, waiting for her to accept, delete or block. */
export function listDirectRequests(): Conversation[] {
  return conversationsWhere(`NOT ${DIRECT_KNOWN}`, false);
}

function conversationsWhere(senders: string, withSent: boolean): Conversation[] {
  const received = db
    .prepare(
      `SELECT id, actor_uri, actor_name, actor_handle, actor_avatar, object_uri, summary, content, read_at, object_json,
              COALESCE(occurred_at, created_at) AS at
         FROM inbox_items WHERE direct = 1 AND actor_uri NOT IN (SELECT actor_uri FROM muted_people) AND ${senders} ORDER BY at ASC`,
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
    object_json: string | null;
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
      others: othersIn(r.object_json, r.actor_uri),
      media: mediaFromJson(r.object_json).filter((x) => /^https?:\/\//.test(x.url)),
      warning: warningOf(r.object_json, r.summary),
    });
    if (r.read_at == null) c.unread++;
  }
  const hidden = new Set((db.prepare("SELECT actor_uri FROM muted_people").all() as { actor_uri: string }[]).map((r) => r.actor_uri));
  for (const m of withSent ? listDirectSent() : []) {
    if (hidden.has(m.to_actor)) continue;
    let c = byActor.get(m.to_actor);
    if (!c) {
      // she started it, and they haven't answered yet
      c = { actorUri: m.to_actor, name: null, handle: null, avatar: null, messages: [], unread: 0, replyToItemId: null, lastAt: m.created_at };
      byActor.set(m.to_actor, c);
    }
    c.name ??= m.to_name;
    c.handle ??= m.to_handle;
    c.avatar ??= m.to_avatar;
    c.messages.push({ from: "me", id: m.id, at: m.created_at, body: m.body, state: m.delivery_state, media: m.media });
  }
  for (const c of byActor.values()) {
    c.messages.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    c.lastAt = c.messages[c.messages.length - 1].at;
  }
  return [...byActor.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0));
}
