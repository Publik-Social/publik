import { db } from "@/db/client";
import { followHandle } from "@/lib/follow";
import { authedRequest } from "@/lib/auth";

/**
 * Diagnostic route for the subscribe flow: GET /api/follow?handle=@user@host[&wait=2000]
 * Performs (or with dry=1 only performs) the lookup + Follow send and reports
 * the resulting local state, so the exact same path the form uses can be
 * inspected without the browser.
 */
export async function GET(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const url = new URL(request.url);
  const handle = url.searchParams.get("handle");
  if (!handle) {
    return Response.json({ error: "missing handle", example: "/api/follow?handle=@user@host&wait=2000" });
  }
  const result = await followHandle(handle);
  if (url.searchParams.has("wait") && result.ok) {
    await new Promise((r) => setTimeout(r, Number(url.searchParams.get("wait")) || 2000));
  }
  const state =
    (db.prepare("SELECT state FROM following WHERE actor_uri = ?").get(result.ok ? result.actor : "n/a") as
      | { state: string }
      | undefined)?.state ?? null;
  return Response.json({ result, state, origin: url.origin });
}
