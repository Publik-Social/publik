/**
 * Her readers (followers), for the Readers list: who they are and whether
 * she follows them back. Who they are is saved when their Follow arrives;
 * followers from before that are filled in from what is
 * already known locally, then looked up on their server in the background.
 */
import { db } from "@/db/client";
import { config } from "@/lib/config";

export type FollowState = "none" | "pending" | "accepted";

/** Whether she follows each person: her request is waiting, or accepted. */
export function followingStates(): Map<string, FollowState> {
  const rows = db.prepare("SELECT actor_uri, state FROM following").all() as { actor_uri: string; state: string }[];
  return new Map(rows.map((r) => [r.actor_uri, r.state === "accepted" ? "accepted" : "pending"]));
}

export type Follower = {
  actor_uri: string;
  handle: string | null;
  name: string | null;
  avatar: string | null;
  followed_at: string;
  /** does she follow them: "none", her request is waiting, or accepted */
  back: FollowState;
};

export function listFollowers(): Follower[] {
  const rows = db
    .prepare(
      `SELECT f.follower_uri AS actor_uri,
              COALESCE(f.handle, g.handle,
                (SELECT i.actor_handle FROM inbox_items i WHERE i.actor_uri = f.follower_uri AND i.actor_handle IS NOT NULL LIMIT 1),
                (SELECT r.handle FROM remote_actors r WHERE r.actor_uri = f.follower_uri)) AS handle,
              COALESCE(f.name, g.name,
                (SELECT i.actor_name FROM inbox_items i WHERE i.actor_uri = f.follower_uri AND i.actor_name IS NOT NULL LIMIT 1)) AS name,
              COALESCE(f.avatar,
                (SELECT i.actor_avatar FROM inbox_items i WHERE i.actor_uri = f.follower_uri AND i.actor_avatar IS NOT NULL
                  ORDER BY i.created_at DESC LIMIT 1)) AS avatar,
              f.created_at AS followed_at,
              g.state AS back
         FROM followers f LEFT JOIN following g ON g.actor_uri = f.follower_uri
        ORDER BY f.created_at DESC`,
    )
    .all() as unknown as (Omit<Follower, "back"> & { back: string | null })[];
  return rows.map((r) => ({ ...r, back: r.back === "accepted" ? "accepted" : r.back === "pending" ? "pending" : "none" }));
}

/** How many people a followers-only post reaches. */
export function countFollowers(): number {
  return Number((db.prepare("SELECT COUNT(*) AS n FROM followers").get() as { n: number }).n);
}

/** Followers saved before their name was kept. */
export function followersMissingProfile(limit = 8): string[] {
  return (
    db.prepare("SELECT follower_uri FROM followers WHERE handle IS NULL ORDER BY created_at DESC LIMIT ?").all(limit) as {
      follower_uri: string;
    }[]
  ).map((r) => r.follower_uri);
}

export type FollowerLookup = (actorUri: string) => Promise<{ handle: string; name: string | null; avatar: string | null } | null>;

async function defaultLookup(): Promise<FollowerLookup> {
  const { federation } = await import("@/federation");
  const { avatarFromActor } = await import("@/lib/threading");
  const { isActor } = await import("@fedify/vocab");
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  return async (actorUri) => {
    const actor = await ctx.lookupObject(actorUri, { documentLoader });
    if (!isActor(actor) || actor.id?.href !== actorUri) return null;
    return {
      handle: `@${actor.preferredUsername?.toString() ?? "?"}@${new URL(actorUri).host}`,
      name: actor.name?.toString() ?? null,
      avatar: await avatarFromActor(ctx, actor).catch(() => null),
    };
  };
}

/**
 * Look up followers whose name was never saved and keep it. Runs after a
 * page is sent; a server that doesn't answer is simply tried again later.
 */
export async function fillFollowerProfiles(lookup?: FollowerLookup): Promise<number> {
  const missing = followersMissingProfile();
  if (missing.length === 0) return 0;
  const find = lookup ?? (await defaultLookup());
  const save = db.prepare("UPDATE followers SET handle = ?, name = COALESCE(name, ?), avatar = COALESCE(avatar, ?) WHERE follower_uri = ?");
  let filled = 0;
  for (const uri of missing) {
    try {
      const who = await find(uri);
      if (!who) continue;
      save.run(who.handle, who.name, who.avatar, uri);
      filled++;
    } catch (error) {
      console.error("[followers] lookup failed:", uri, String(error).slice(0, 200));
    }
  }
  return filled;
}
