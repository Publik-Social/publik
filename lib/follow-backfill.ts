/**
 * When someone accepts her follow, their earlier posts would never reach
 * the feed: servers only deliver what is posted from then on. So on Accept
 * the newest page of their public outbox (what their profile page already
 * shows, lib/remote-profile) is copied into inbox_items, where the feed
 * reads it, sorted in by each post's own date.
 *
 * Only public posts and boosts, no replies (fetchRemoteProfile filters).
 * Rows are written like delivered ones and dedupe with them, so a post that
 * later arrives by delivery, or an edit of it, lands on the same row.
 */
import { db } from "@/db/client";
import { fetchRemoteProfile, type ProfileDeps } from "@/lib/remote-profile";
import { upsertInboxItem } from "@/lib/social";

/** Copy their recent public posts into the feed. Returns how many rows were written. */
export async function backfillFollowed(actorUri: string, deps?: ProfileDeps): Promise<number> {
  const result = await fetchRemoteProfile(actorUri, deps);
  if (!result.ok) return 0;
  const { profile } = result;
  // the profile fetch is ours to trust only for the actor we asked about
  if (profile.actorUri !== actorUri) return 0;

  const objectJsonOf = db.prepare("SELECT object_json FROM remote_objects WHERE object_uri = ?");
  let written = 0;
  for (const row of profile.rows) {
    if (!row.object_uri) continue;
    const stored = objectJsonOf.get(row.object_uri) as { object_json: string } | undefined;
    const objectJson = stored?.object_json ?? null;
    const actor = {
      actorUri: profile.actorUri,
      actorName: profile.name,
      actorAvatar: profile.avatar,
      actorHandle: profile.handle,
    };
    if (row.activity_type === "Announce") {
      upsertInboxItem({
        activityType: "Announce",
        ...actor,
        objectUri: row.object_uri,
        direct: false,
        content: row.content,
        // a boost is dated when they boosted it, which the outbox page may not say;
        // the boosted post's date keeps it among posts of that time
        occurredAt: row.occurred_at,
        objectJson,
      });
    } else {
      upsertInboxItem({
        activityType: "Create",
        ...actor,
        objectUri: row.object_uri,
        kind: row.kind,
        summary: row.summary,
        content: row.content,
        // already read from the post and limited to http(s) links
        media: row.media_json ? (JSON.parse(row.media_json) as unknown[]) : null,
        inReplyTo: null,
        isMention: false,
        direct: false,
        occurredAt: row.occurred_at,
        objectJson,
      });
    }
    written++;
  }
  return written;
}
