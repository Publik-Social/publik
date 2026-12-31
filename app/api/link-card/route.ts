/**
 * GET /api/link-card?u=<address> — the card for a link in the post box, or
 * null. Not a server action: those wait for each other in the browser, so a
 * slow site in a link held up the post itself.
 */
import { isAuthed } from "@/lib/auth";
import { makeOwnCard } from "@/lib/link-cards";
import { safeUrl } from "@/lib/people-href";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!(await isAuthed())) return Response.json({ error: "log in first" }, { status: 401 });
  const url = safeUrl(new URL(request.url).searchParams.get("u") ?? "");
  return Response.json(url ? await makeOwnCard(url) : null, { headers: { "Cache-Control": "no-store" } });
}
