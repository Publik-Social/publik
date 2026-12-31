/** Someone else's episode that reached her: the facts, who made it, the replies she can see, and an answer to her. */
import { db } from "@/db/client";
import { localPostIdOf } from "@/lib/activity";
import { knownPerson } from "@/lib/actor-cards";
import { originOf } from "@/lib/social";
import { episodeOf } from "@/lib/episode-note";
import { byMoment, replyWords, type EpisodeReply } from "@/lib/podcast";
import { getPost } from "@/lib/posts";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { showSensitive, warningOf } from "@/lib/sensitive";
import { hiddenActors } from "@/lib/muted";
import { stripHtml } from "@/lib/text";

type Row = {
  activity_type: string;
  actor_uri: string;
  actor_name: string | null;
  actor_handle: string | null;
  actor_avatar: string | null;
  object_uri: string;
  content: string | null;
  summary: string | null;
  object_json: string | null;
  at: string;
};

export function getListening(uri: string) {
  // what its maker sent first, a repost of it otherwise
  const row = db
    .prepare("SELECT *, COALESCE(occurred_at, created_at) AS at FROM inbox_items WHERE object_uri = ? AND direct = 0 AND object_json IS NOT NULL ORDER BY activity_type = 'Create' DESC LIMIT 1")
    .get(uri) as Row | undefined;
  const seen = row ? null : (db.prepare("SELECT object_json, actor_uri FROM remote_objects WHERE object_uri = ?").get(uri) as { object_json: string; actor_uri: string } | undefined);
  const json = row?.object_json ?? seen?.object_json;
  const card = episodeOf(json);
  if (!card) return null;
  const made = row?.activity_type === "Create" ? { uri: row.actor_uri, name: row.actor_name, handle: row.actor_handle, avatar: row.actor_avatar } : null;
  const met = seen ? { uri: seen.actor_uri, ...knownPerson(seen.actor_uri) } : null;
  const author = made ?? met ?? originOf(json ?? null) ?? { uri, name: null, handle: null, avatar: null };

  const base = { about: null, kept: false, answered: null };
  const hidden = hiddenActors();
  const showing = showSensitive();
  const theirs = (
    db.prepare("SELECT *, COALESCE(occurred_at, created_at) AS at FROM inbox_items WHERE activity_type = 'Create' AND direct = 0 AND in_reply_to = ? GROUP BY object_uri").all(uri) as Row[]
  ).flatMap((r): EpisodeReply[] => {
    const text = stripHtml(r.content ?? "").trim();
    const warning = warningOf(r.object_json, r.summary);
    if (!text || hidden.has(r.actor_uri) || (warning && !showing)) return [];
    return [{ uri: r.object_uri, name: r.actor_name || r.actor_handle || r.actor_uri, handle: r.actor_handle, avatar: r.actor_avatar, warning, ...replyWords(text), when: r.at, ...base }];
  });
  const me = getProfile();
  const mine = (
    db.prepare("SELECT id, body, published_at FROM posts WHERE in_reply_to = ? AND published_at IS NOT NULL").all(uri) as { id: string; body: string; published_at: string }[]
  ).map((p): EpisodeReply => ({
    uri: `${config.origin.replace(/\/$/, "")}/posts/${p.id}`,
    name: me.name,
    handle: config.displayHandle,
    avatar: me.avatarUrl,
    warning: null,
    ...replyWords(p.body),
    when: p.published_at,
    ...base,
  }));

  // the maker names the replies the episode answers; one of them may be hers
  const answer = card.answers.flatMap((a) => {
    const id = localPostIdOf(a.uri);
    const post = id && a.uri.startsWith(config.origin.replace(/\/$/, "") + "/") ? getPost(id) : null;
    return post ? [{ at: a.at, text: replyWords(post.body ?? "").text }] : [];
  })[0];
  return { card, author, replies: [...theirs, ...mine].sort(byMoment), answer: answer ?? toldInReply(author.uri, card.url) };
}

/**
 * A reply of hers that only followers may see isn't named in the episode,
 * which is public. Its maker still wrote back "I answer you in episode 12,
 * from 4:12: https://…/podcast/12?t=252", so read it from there.
 */
function toldInReply(maker: string, episodeUrl: string): { at: number | null; text: string } | null {
  // links are kept as people see them, without https://
  const link = episodeUrl.replace(/^https?:\/\//, "");
  const rows = db
    .prepare("SELECT content, in_reply_to FROM inbox_items WHERE activity_type = 'Create' AND actor_uri = ? AND in_reply_to IS NOT NULL AND instr(content, ?) > 0")
    .all(maker, link) as { content: string; in_reply_to: string }[];
  for (const r of rows) {
    const after = r.content.slice(r.content.indexOf(link) + link.length);
    // "/podcast/1" is also the start of "/podcast/12"
    const at = /^(?:\?t=(\d{1,6}))?(?!\d)/.exec(after);
    const id = at && localPostIdOf(r.in_reply_to);
    const post = id && getPost(id);
    if (post) return { at: at[1] ? Number(at[1]) : null, text: replyWords(post.body ?? "").text };
  }
  return null;
}
