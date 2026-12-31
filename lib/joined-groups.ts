/**
 * Groups she joined (on any server, another Publik's included): following
 * rows whose account is a Group. Used for "Post to" in the composer, and to
 * send a reply back through the group whose thread it answers.
 */
import type { Group } from "@fedify/vocab";
import { db } from "@/db/client";
import { localPostIdOf } from "@/lib/activity";
import { audienceOf, tagsActor } from "@/lib/addressing";
import { config } from "@/lib/config";
import { groupHandle, groupPostsForObject, isMembersOnly, listGroups } from "@/lib/groups";

export type JoinedGroup = {
  actorUri: string;
  handle: string;
  name: string | null;
  /** only members can read it: posts go to the group alone, privately */
  private: boolean;
};

/**
 * Whether a group only lets members read. There's no standard word for it;
 * a Publik members-only group approves each person and asks not to be
 * listed in directories (discoverable: false), so that's what counts.
 */
export function groupIsMembersOnly(group: Group): boolean {
  return group.manuallyApprovesFollowers === true && group.discoverable === false;
}

/** The group told her server it changed (an Update of its profile). */
export function noteGroupPrivacy(actorUri: string, membersOnly: boolean): void {
  db.prepare("UPDATE following SET group_private = ? WHERE actor_uri = ? AND actor_type = 'Group'").run(membersOnly ? 1 : 0, actorUri);
}

export function joinedGroups(): JoinedGroup[] {
  return (
    db
      .prepare("SELECT actor_uri, handle, name, group_private FROM following WHERE actor_type = 'Group' AND state = 'accepted' AND handle IS NOT NULL ORDER BY name")
      .all() as { actor_uri: string; handle: string; name: string | null; group_private: number }[]
  ).map((r) => ({ actorUri: r.actor_uri, handle: r.handle, name: r.name, private: Number(r.group_private) === 1 }));
}

export function joinedGroup(actorUri: string | null | undefined): JoinedGroup | null {
  if (!actorUri) return null;
  return joinedGroups().find((g) => g.actorUri === actorUri) ?? null;
}

/** The groups she runs here. She isn't a member of them, but her replies belong in them just as much. */
function ownGroups(): JoinedGroup[] {
  return listGroups().map((g) => ({ actorUri: `${config.origin}/users/${g.id}`, handle: groupHandle(g.id), name: g.name, private: isMembersOnly(g) }));
}

/** A group her reply can go to: one she joined or one she runs. */
export function replyGroup(actorUri: string | null | undefined): JoinedGroup | null {
  if (!actorUri) return null;
  return [...joinedGroups(), ...ownGroups()].find((g) => g.actorUri === actorUri) ?? null;
}

type Told = { group: string | null; replyTo: string | null };

/**
 * What a post says itself: the group it was written in, and what it answers.
 * Publik names the group as the audience; from Mastodon a reply in a group
 * mentions it. (A first post that only mentions a group may never have been
 * let in, so that counts for replies alone.)
 */
function toldBy(json: string | null, uris: Set<string>): Told {
  try {
    const o = JSON.parse(json ?? "{}") as Record<string, unknown>;
    const parent = Array.isArray(o.inReplyTo) ? o.inReplyTo[0] : o.inReplyTo;
    const replyTo = typeof parent === "string" ? parent : ((parent as { id?: string } | null | undefined)?.id ?? null);
    const written = audienceOf({ audience: o.audience }).find((u) => uris.has(u));
    const named = replyTo ? (audienceOf(o).find((u) => uris.has(u)) ?? [...uris].find((u) => tagsActor(json, u))) : undefined;
    return { group: written ?? named ?? null, replyTo };
  } catch {
    return { group: null, replyTo: null };
  }
}

/**
 * The group a post belongs to: a group she joined boosted it, one she runs
 * holds it, it says so itself, or it answers a post in one. A reply to it then goes back through
 * that group. The group passes on first posts only, so between a reply and
 * its first post there are often replies that never reached her.
 */
export function groupOfPost(objectUri: string): JoinedGroup | null {
  const groups = [...joinedGroups(), ...ownGroups()];
  if (groups.length === 0) return null;
  const uris = new Set(groups.map((g) => g.actorUri));
  let uri: string | null = objectUri;
  for (let depth = 0; uri && depth < 10; depth++) {
    const rows = db
      .prepare("SELECT actor_uri, activity_type, in_reply_to, object_json FROM inbox_items WHERE object_uri = ?")
      .all(uri) as { actor_uri: string; activity_type: string; in_reply_to: string | null; object_json: string | null }[];
    // boosted by a group she's in, or (members-only groups) a copy the group sent as its own
    const boost = rows.find((r) => (r.activity_type === "Announce" || r.activity_type === "Create") && uris.has(r.actor_uri));
    if (boost) return groups.find((g) => g.actorUri === boost.actor_uri) ?? null;
    // shared in a group she runs
    const here = groupPostsForObject(uri).find((p) => p.state === "shared");
    if (here) return groups.find((g) => g.actorUri === `${config.origin}/users/${here.group_id}`) ?? null;
    // her own post in a group, being answered
    const ownId = localPostIdOf(uri);
    const mine = ownId
      ? (db.prepare("SELECT to_group, in_reply_to FROM posts WHERE id = ?").get(ownId) as
          | { to_group: string | null; in_reply_to: string | null }
          | undefined)
      : undefined;
    if (mine?.to_group && uris.has(mine.to_group)) return groups.find((g) => g.actorUri === mine.to_group) ?? null;
    const seen = db.prepare("SELECT object_json FROM remote_objects WHERE object_uri = ?").get(uri) as { object_json: string } | undefined;
    const told = [...rows, ...(seen ? [seen] : [])].map((r) => toldBy(r.object_json, uris));
    const named = told.find((t) => t.group)?.group;
    if (named) return groups.find((g) => g.actorUri === named) ?? null;
    uri = rows.find((r) => r.in_reply_to)?.in_reply_to ?? mine?.in_reply_to ?? told.find((t) => t.replyTo)?.replyTo ?? null;
  }
  return null;
}

/** A group she's in or asked to join, for her Groups tab. */
export type Membership = JoinedGroup & { waiting: boolean };

export function myMemberships(): Membership[] {
  return (
    db
      .prepare("SELECT actor_uri, handle, name, group_private, state FROM following WHERE actor_type = 'Group' ORDER BY state = 'pending', name")
      .all() as { actor_uri: string; handle: string | null; name: string | null; group_private: number; state: string }[]
  ).map((r) => ({
    actorUri: r.actor_uri,
    handle: r.handle ?? r.actor_uri,
    name: r.name,
    private: Number(r.group_private) === 1,
    waiting: r.state !== "accepted",
  }));
}
