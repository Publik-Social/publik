/**
 * Outbound boosts: she re-shares a public post -> a signed Announce to her
 * followers (shared inboxes) and to the author, so it shows on their
 * notifications. Un-boosting sends Undo(Announce) to the same audience,
 * embedding the original Announce id (that is what servers match on).
 *
 * Only public posts can be boosted: re-sharing a followers-only post would
 * widen its audience beyond what the author chose.
 *
 * Network calls are injectable so tests never federate anything.
 */
import { Announce, PUBLIC_COLLECTION, Undo } from "@fedify/vocab";
import { db, newId } from "@/db/client";
import { authorOf, defaultDeps, isPublicPost, type InteractionDeps } from "@/lib/interactions";

export function boostedUris(): string[] {
  return (db.prepare("SELECT object_uri FROM boosts_sent").all() as { object_uri: string }[]).map((r) => String(r.object_uri));
}

export type BoostResult =
  | { ok: true; boosted: boolean }
  | { ok: false; error: "unknown-post" | "not-public" | "no-author" | "send" };

export async function boostPost(objectUri: string, deps?: InteractionDeps): Promise<BoostResult> {
  if (db.prepare("SELECT 1 FROM boosts_sent WHERE object_uri = ?").get(objectUri)) return { ok: true, boosted: true };
  const authorUri = authorOf(objectUri);
  if (!authorUri) return { ok: false, error: "unknown-post" };
  if (!isPublicPost(objectUri)) return { ok: false, error: "not-public" };
  const d = deps ?? (await defaultDeps());
  try {
    const author = await d.resolveActor(authorUri);
    if (!author?.id) return { ok: false, error: "no-author" };
    const me = d.me();
    const id = new URL(`#boosts/${newId()}`, me);
    const announce = new Announce({
      id,
      actor: me,
      object: new URL(objectUri),
      to: PUBLIC_COLLECTION,
      ccs: [d.followers(), author.id],
      published: Temporal.Now.instant(),
    });
    await d.send("followers", announce);
    // record once the followers fan-out is queued; the author ping is a bonus
    db.prepare("INSERT OR IGNORE INTO boosts_sent (object_uri, author_uri, activity_id) VALUES (?, ?, ?)").run(
      objectUri,
      authorUri,
      id.href,
    );
    try {
      await d.send(author, announce);
    } catch (e) {
      console.error("[boost] author delivery failed:", e);
    }
    return { ok: true, boosted: true };
  } catch (e) {
    console.error("[boost] send failed:", e);
    return { ok: false, error: "send" };
  }
}

export async function unboostPost(objectUri: string, deps?: InteractionDeps): Promise<BoostResult> {
  const row = db.prepare("SELECT author_uri, activity_id FROM boosts_sent WHERE object_uri = ?").get(objectUri) as
    | { author_uri: string; activity_id: string }
    | undefined;
  if (!row) return { ok: true, boosted: false };
  const d = deps ?? (await defaultDeps());
  const me = d.me();
  const undo = new Undo({
    id: new URL(`#undo/${newId()}`, me),
    actor: me,
    object: new Announce({ id: new URL(row.activity_id), actor: me, object: new URL(objectUri) }),
    to: PUBLIC_COLLECTION,
    ccs: [d.followers(), new URL(row.author_uri)],
  });
  try {
    await d.send("followers", undo);
  } catch (e) {
    console.error("[boost] undo delivery to followers failed:", e);
  }
  try {
    const author = await d.resolveActor(row.author_uri);
    if (author?.id) await d.send(author, undo);
  } catch (e) {
    console.error("[boost] undo delivery to author failed:", e);
  }
  // locally un-boosted either way; remote copies may lag
  db.prepare("DELETE FROM boosts_sent WHERE object_uri = ?").run(objectUri);
  return { ok: true, boosted: false };
}
