import { timingSafeEqual } from "node:crypto";
import { hostedBy } from "@/lib/email/config";
import { saveSupportSettings, supportSettings } from "@/lib/support/config";
import { stopEveryone } from "@/lib/support/supporters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/support/stop: the host calls this before it deletes a hosted
 * copy, because Mollie would go on charging the readers. `left` is how many
 * payments couldn't be stopped.
 */
export async function POST(request: Request) {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${process.env.PLAN_KEY ?? ""}`);
  if (!hostedBy() || !process.env.PLAN_KEY || given.length !== want.length || !timingSafeEqual(given, want)) {
    return new Response("Not found", { status: 404 });
  }
  saveSupportSettings({ ...supportSettings(), on: false });
  return Response.json({ left: await stopEveryone() });
}
