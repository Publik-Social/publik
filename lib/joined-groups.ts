/**
 * Groups she joined (on any server, another Publik's included): following
 * rows whose account is a Group. Used for "Post to" in the composer, and to
 * send a reply back through the group whose thread it answers.
 */
import { db } from "@/db/client";
import { localPostIdOf } from "@/lib/activity";

export type JoinedGroup = { actorUri: string; handle: string; name: string | null };

export function joinedGroups(): JoinedGroup[] {
  return (
    db
      .prepare("SELECT actor_uri, handle, name FROM following WHERE actor_type = 'Group' AND state = 'accepted' AND handle IS NOT NULL ORDER BY name")
      .all() as { actor_uri: string; handle: string; name: string | null }[]
  ).map((r) => ({ actorUri: r.actor_uri, handle: r.handle, name: r.name }));
}

export function joinedGroup(actorUri: string | null | undefined): JoinedGroup | null {
  if (!actorUri) return null;
  return joinedGroups().find((g) => g.actorUri === actorUri) ?? null;
}

/**
 * The group a post reached her through: a group she joined boosted it, or
 * it answers a post one did. A reply to it then goes back through that group.
 */
export function groupOfPost(objectUri: string): JoinedGroup | null {
  const groups = joinedGroups();
  if (groups.length === 0) return null;
  const uris = new Set(groups.map((g) => g.actorUri));
  let uri: string | null = objectUri;
  for (let depth = 0; uri && depth < 10; depth++) {
    const rows = db
      .prepare("SELECT actor_uri, activity_type, in_reply_to FROM inbox_items WHERE object_uri = ?")
      .all(uri) as { actor_uri: string; activity_type: string; in_reply_to: string | null }[];
    const boost = rows.find((r) => r.activity_type === "Announce" && uris.has(r.actor_uri));
    if (boost) return groups.find((g) => g.actorUri === boost.actor_uri) ?? null;
    // her own post in a group, being answered
    const ownId = localPostIdOf(uri);
    const mine = ownId
      ? (db.prepare("SELECT to_group, in_reply_to FROM posts WHERE id = ?").get(ownId) as
          | { to_group: string | null; in_reply_to: string | null }
          | undefined)
      : undefined;
    if (mine?.to_group && uris.has(mine.to_group)) return groups.find((g) => g.actorUri === mine.to_group) ?? null;
    uri = rows.find((r) => r.in_reply_to)?.in_reply_to ?? mine?.in_reply_to ?? null;
  }
  return null;
}
