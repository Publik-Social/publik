import { db } from "@/db/client";
import { authedRequest } from "@/lib/auth";
import { backfillParent, maintenanceContext, repairMissingMedia } from "@/lib/threading";

export const runtime = "nodejs";

/**
 * POST /api/backfill — catch the originals: for every arrived reply whose
 * parent we've never seen, fetch the parent (signed) and store a context row.
 * Returns how many were stored / not found.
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
      const outcome = "error: " + String(e).slice(0, 120);
      results.push({ parent: in_reply_to, result: outcome });
      notFound++;
    }
  }
  return Response.json({ scanned: orphans.length, stored, notFound, mediaFixed, results });
}
