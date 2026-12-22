import { buildPageCard } from "@/lib/page-card";
import { needsSetup } from "@/lib/setup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What this page has beyond posts, for other Publiks that show it (lib/page-card). Public, like the page. */
export function GET() {
  if (needsSetup()) return Response.json({ error: "not set up yet" }, { status: 404 });
  return Response.json(buildPageCard(), { headers: { "Cache-Control": "public, max-age=60" } });
}
