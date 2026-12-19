import { db } from "@/db/client";
import { authedRequest } from "@/lib/auth";
import { backfillParent, maintenanceContext, repairMissingMedia, avatarFromActor } from "@/lib/threading";
import { config } from "@/lib/config";

export const runtime = "nodejs";

/**
 * POST /api/backfill — the catch-up pass for the reading model:
 * 1. media re-extraction for arrived rows where extraction failed,
 * 2. thread parents fetched (signed) for arrived replies to unknown posts,
 * 3. avatars fetched for actors whose rows miss one (authorized fetch).
 */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) {
    return Response.json({ error: "log in first" }, { status: 401 });
  }
  const mediaFixed = repairMissingMedia();

  const orphans = db
    .prepare(
      `SELECT DISTINCT in_reply_to FROM inbox_items
       WHERE activity_type = 'Create' AND in_reply_to IS NOT NULL
       AND in_reply_to NOT IN (SELECT object_uri FROM inbox_items)
       AND in_reply_to NOT IN (SELECT '/posts/' || id FROM posts)
       LIMIT 25`,
    )
    .all() as { in_reply_to: string }[];

  const context = maintenanceContext();
  const documentLoader = await context.getDocumentLoader({ identifier: config.handle });

  let stored = 0;
  let notFound = 0;
  const results: { parent: string; result: string }[] = [];
  for (const { in_reply_to } of orphans) {
    try {
      const outcome = await backfillParent(context, in_reply_to);
      results.push({ parent: in_reply_to, result: outcome });
      if (outcome === "stored") stored++;
      if (outcome === "not-found") notFound++;
    } catch (e) {
      results.push({ parent: in_reply_to, result: "error: " + String(e).slice(0, 120) });
      notFound++;
    }
  }

  // avatars: fetch actor docs for everyone whose rows miss one
  const actors = db
    .prepare(
      "SELECT DISTINCT actor_uri FROM inbox_items WHERE actor_avatar IS NULL LIMIT 15",
    )
    .all() as { actor_uri: string }[];
  let avatarsBackfilled = 0;
  for (const { actor_uri } of actors) {
    try {
      const actor = await context.lookupObject(actor_uri, { documentLoader });
      const avatar = await avatarFromActor(context, actor);
      if (avatar) {
        db.prepare("UPDATE inbox_items SET actor_avatar = ? WHERE actor_uri = ?").run(avatar, actor_uri);
        avatarsBackfilled++;
      }
    } catch {
      // unreachable hosts roll over to the next pass
    }
  }

  return Response.json({
    scanned: orphans.length,
    stored,
    notFound,
    mediaFixed,
    avatarsBackfilled,
    results,
  });
}
