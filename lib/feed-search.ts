/** Finding posts in her feed: everything that reached this server from the people, groups and blogs she follows. */
import { db } from "@/db/client";
import { blogActor, listBlogs, listBlogPosts } from "@/lib/blogs";
import { ownGroups } from "@/lib/joined-groups";
import { listFeedRows, type FollowingItem } from "@/lib/social";

/** Everyone whose posts are in her feed, by the address their posts carry. */
export function feedSources(): Set<string> {
  const followed = db.prepare("SELECT actor_uri FROM following WHERE state = 'accepted'").all() as { actor_uri: string }[];
  return new Set([...followed.map((f) => f.actor_uri), ...ownGroups().map((g) => g.actorUri), ...listBlogs().map((b) => blogActor(b.id))]);
}

const newestFirst = (rows: FollowingItem[]) => rows.sort((a, b) => (b.occurred_at ?? "").localeCompare(a.occurred_at ?? ""));

/** Those with a hashtag (a tagKey). */
export const taggedInFeed = (key: string): FollowingItem[] =>
  newestFirst([
    ...listFeedRows("instr(content, '#') > 0 AND has_tag(content, ?)", key, feedSources()),
    ...listBlogPosts("instr(p.text, '#') > 0 AND has_tag(p.text, ?)", key),
  ]);

/** Those with all the words of a search. An essay's title is only in what its server sent. */
export const searchFeed = (query: string): FollowingItem[] =>
  newestFirst([
    ...listFeedRows(
      `finds(COALESCE(content, '') || ' ' || COALESCE(summary, '') || CASE WHEN object_json LIKE '%"Article"%' AND json_valid(object_json) THEN ' ' || COALESCE(json_extract(object_json, '$.name'), '') ELSE '' END, ?)`,
      query,
      feedSources(),
    ),
    ...listBlogPosts("finds(COALESCE(p.title, '') || ' ' || COALESCE(p.text, ''), ?)", query),
  ]);
