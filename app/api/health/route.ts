/**
 * For hosts and uptime checks: 200 when the server is up and the database
 * answers, 503 when it doesn't. Says nothing about the owner or content.
 */
import { db } from "@/db/client";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    db.prepare("SELECT 1").get();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
