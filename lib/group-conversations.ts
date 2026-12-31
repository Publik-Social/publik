/**
 * A Publik group's conversations with their replies, read from the group's
 * own server (app/groups/[id]/conversations), for the group's page in a
 * member's Publik. The group passes on only first posts, so the replies
 * reach members' servers no other way.
 */
import type { FollowingItem } from "@/lib/social";
import type { ExtractedMedia } from "@/lib/attachments";
import { stripHtml } from "@/lib/text";

export type GroupConversation = { root: FollowingItem; replies: FollowingItem[]; pinned: boolean };

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** Where a Publik group (…/users/{id}) keeps its conversations; null for anything else (a Lemmy community). */
export function conversationsUrl(actorUri: string): string | null {
  try {
    const u = new URL(actorUri);
    const m = /^\/users\/([a-z0-9_-]+)$/i.exec(u.pathname);
    return m ? `${u.origin}/groups/${m[1]}/conversations` : null;
  } catch {
    return null;
  }
}

/** Read the collection; anything that isn't a well-formed note from the same server is left out. */
export function readConversations(raw: unknown, groupUri: string): GroupConversation[] | null {
  if (!isObj(raw) || !Array.isArray(raw.orderedItems)) return null;
  const origin = new URL(groupUri).origin;
  if (str(raw.attributedTo) !== groupUri) return null;
  const out: GroupConversation[] = [];
  for (const it of raw.orderedItems.slice(0, 50)) {
    const root = toItem(it, origin);
    if (!root || !isObj(it)) continue;
    const replies = (isObj(it.replies) && Array.isArray(it.replies.items) ? it.replies.items : [])
      .slice(0, 200)
      .map((r) => toItem(r, origin))
      .filter((r): r is FollowingItem => r != null);
    out.push({ root: { ...root, replies: replies.length }, replies, pinned: it.pinned === true });
  }
  return out;
}

function toItem(v: unknown, origin: string): FollowingItem | null {
  if (!isObj(v) || v.type !== "Note") return null;
  const id = str(v.id);
  const who = isObj(v.attributedTo) ? v.attributedTo : null;
  const actor = who ? str(who.id) : null;
  const published = str(v.published);
  if (!id || !actor || !published || !/^https?:\/\//.test(id) || !/^https?:\/\//.test(actor)) return null;
  const media: ExtractedMedia[] = (Array.isArray(v.attachment) ? v.attachment : []).flatMap((a) => {
    if (!isObj(a) || !str(a.url) || !/^https?:\/\//.test(String(a.url))) return [];
    const type = a.type === "Video" ? "video" : a.type === "Audio" ? "audio" : "image";
    return [{ url: String(a.url), type, mime: str(a.mediaType) ?? "", alt: str(a.name) ?? "" } as ExtractedMedia];
  });
  const icon = who && isObj(who.icon) ? str(who.icon.url) : null;
  const title = str(v.name);
  // plain text as the group keeps it; older rows still hold their HTML
  const text = stripHtml(str(v.content) ?? "").trim();
  void origin;
  return {
    id: `group:${id}`,
    activity_type: "Create",
    actor_uri: actor,
    actor_name: who ? str(who.name) : null,
    actor_avatar: icon && /^https?:\/\//.test(icon) ? icon : null,
    actor_handle: str(v.handle),
    object_uri: id,
    kind: media.some((m) => m.type === "video") ? "video" : media.length > 0 ? "photo" : "note",
    summary: null,
    content: title ? `${title}\n\n${text}`.trim() : text,
    media_json: media.length > 0 ? JSON.stringify(media) : null,
    in_reply_to: str(v.inReplyTo),
    is_mention: 0,
    direct: 0,
    occurred_at: published,
    read_at: null,
    boostable: true,
  };
}

/**
 * A members-only group's conversations, put together from the copies it sent
 * her: each first post with every answer below it, oldest first. The
 * conversation with the newest answer comes first. An answer to something
 * from before she joined starts its own.
 */
export function conversationsFromCopies(rows: FollowingItem[]): GroupConversation[] {
  const at = (r: FollowingItem) => r.occurred_at ?? "";
  const copies = rows.filter((r) => r.activity_type === "Create" && r.object_uri);
  const byUri = new Map(copies.map((r) => [r.object_uri, r]));
  const rootOf = (r: FollowingItem) => {
    let top = r;
    const path = new Set([r]);
    for (let up = byUri.get(top.in_reply_to); up && !path.has(up); up = byUri.get(top.in_reply_to)) {
      path.add(up);
      top = up;
    }
    return top;
  };
  const threads = new Map<FollowingItem, FollowingItem[]>();
  for (const r of copies) {
    const root = rootOf(r);
    const replies = threads.get(root) ?? [];
    if (r !== root) replies.push(r);
    threads.set(root, replies);
  }
  return [...threads]
    .map(([root, replies]) => ({ root: { ...root, replies: replies.length }, replies: replies.sort((a, b) => at(a).localeCompare(at(b))), pinned: false }))
    .sort((a, b) => at(b.replies.at(-1) ?? b.root).localeCompare(at(a.replies.at(-1) ?? a.root)));
}
