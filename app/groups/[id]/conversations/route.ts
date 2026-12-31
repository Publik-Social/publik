import { config } from "@/lib/config";
import { getGroup, isByEmail, isMembersOnly, listReplies, listThreads, type GroupPost } from "@/lib/groups";

/**
 * A public group's conversations, replies included, as an ActivityStreams
 * collection. A member's Publik reads it to show the group's page with whole
 * threads: the group itself passes on only first posts (boosting every reply
 * would flood members' home timelines on Mastodon), so replies never reach
 * members' servers otherwise. Members-only groups answer 404: their members
 * already get every post and reply as copies.
 */
export const dynamic = "force-dynamic";

const THREADS = 30;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const group = getGroup(id);
  if (!group || isMembersOnly(group)) return new Response("Not found", { status: 404 });
  const groupUri = `${config.origin}/users/${group.id}`;
  const self = `${config.origin}/groups/${group.id}/conversations`;
  const items = listThreads(group.id, THREADS).map((t) => ({
    ...note(t),
    pinned: t.pinned === 1,
    replies: {
      type: "Collection",
      items: t.replies > 0 ? listReplies(group.id, t.object_uri).map(note) : [],
    },
  }));
  const body = {
    "@context": "https://www.w3.org/ns/activitystreams",
    id: self,
    type: "OrderedCollection",
    attributedTo: groupUri,
    totalItems: items.length,
    orderedItems: items,
  };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/activity+json; charset=utf-8", "cache-control": "public, max-age=60" },
  });
}

/** One group post as a Note, with who wrote it inline so the reader needn't look each writer up. */
function note(p: GroupPost) {
  return {
    id: p.object_uri,
    type: "Note",
    attributedTo: {
      // someone who joined with an email has no account of their own to lead to
      id: isByEmail(p.actor_uri) ? `${config.origin}/users/${p.group_id}` : p.actor_uri,
      type: "Person",
      name: p.actor_name,
      preferredUsername: p.actor_handle?.replace(/^@/, "").split("@")[0] ?? null,
      icon: p.actor_avatar ? { type: "Image", url: p.actor_avatar } : null,
    },
    handle: p.actor_handle,
    name: p.title,
    content: p.content,
    mediaType: "text/plain",
    url: p.url ?? p.object_uri,
    inReplyTo: p.in_reply_to,
    published: p.published_at,
    attachment: media(p.media_json),
  };
}

function media(json: string | null): { type: string; mediaType: string; url: string; name: string }[] {
  if (!json) return [];
  try {
    const list = JSON.parse(json) as { url?: unknown; type?: unknown; mime?: unknown; alt?: unknown }[];
    return list
      .filter((m) => typeof m.url === "string" && /^https?:\/\//.test(m.url))
      .slice(0, 4)
      .map((m) => ({
        type: m.type === "video" ? "Video" : m.type === "audio" ? "Audio" : "Image",
        mediaType: typeof m.mime === "string" ? m.mime : m.type === "video" ? "video/mp4" : "image/jpeg",
        url: String(m.url),
        name: typeof m.alt === "string" ? m.alt : "",
      }));
  } catch {
    return [];
  }
}
