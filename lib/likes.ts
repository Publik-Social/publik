/**
 * Outbound likes: she likes a post in her stream -> a signed Like to the
 * author's inbox; un-liking sends Undo(Like) embedding the original Like
 * (Mastodon matches the undo by the Like's id + actor). Only HER like
 * state is known — no remote like counts (calm, and nothing to fetch).
 *
 * Network calls are injectable so tests never federate anything.
 */
import { Like, Undo } from "@fedify/vocab";
import { db, newId } from "@/db/client";
import { authorOf, defaultDeps, type InteractionDeps } from "@/lib/interactions";

export type LikeDeps = InteractionDeps;

export function likedUris(): string[] {
  return (db.prepare("SELECT object_uri FROM likes_sent").all() as { object_uri: string }[]).map((r) => String(r.object_uri));
}

export type LikeResult = { ok: true; liked: boolean } | { ok: false; error: "unknown-post" | "no-author" | "send" };

export async function likePost(objectUri: string, deps?: LikeDeps): Promise<LikeResult> {
  if (db.prepare("SELECT 1 FROM likes_sent WHERE object_uri = ?").get(objectUri)) return { ok: true, liked: true };
  const authorUri = authorOf(objectUri);
  if (!authorUri) return { ok: false, error: "unknown-post" };
  const d = deps ?? (await defaultDeps());
  try {
    const author = await d.resolveActor(authorUri);
    if (!author?.id) return { ok: false, error: "no-author" };
    const me = d.me();
    const id = new URL(`#likes/${newId()}`, me);
    await d.send(author, new Like({ id, actor: me, object: new URL(objectUri), to: author.id }));
    db.prepare("INSERT OR IGNORE INTO likes_sent (object_uri, author_uri, activity_id) VALUES (?, ?, ?)").run(
      objectUri,
      authorUri,
      id.href,
    );
    return { ok: true, liked: true };
  } catch (e) {
    console.error("[like] send failed:", e);
    return { ok: false, error: "send" };
  }
}

export async function unlikePost(objectUri: string, deps?: LikeDeps): Promise<LikeResult> {
  const row = db.prepare("SELECT author_uri, activity_id FROM likes_sent WHERE object_uri = ?").get(objectUri) as
    | { author_uri: string; activity_id: string }
    | undefined;
  if (!row) return { ok: true, liked: false };
  const d = deps ?? (await defaultDeps());
  try {
    const author = await d.resolveActor(row.author_uri);
    if (author?.id) {
      const me = d.me();
      await d.send(
        author,
        new Undo({
          id: new URL(`#undo/${newId()}`, me),
          actor: me,
          object: new Like({ id: new URL(row.activity_id), actor: me, object: new URL(objectUri) }),
          to: author.id,
        }),
      );
    }
  } catch (e) {
    // like unfollow: locally dead either way; the remote count may lag
    console.error("[like] undo delivery failed:", e);
  }
  db.prepare("DELETE FROM likes_sent WHERE object_uri = ?").run(objectUri);
  return { ok: true, liked: false };
}
