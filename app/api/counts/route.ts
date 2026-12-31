/**
 * The header badges' numbers, for the minute poll (components/live-counts):
 * unread direct messages and new things in Activity. Signed in only.
 */
import { authedRequest } from "@/lib/auth";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  return Response.json({ unread: unreadCount(), activity: unreadActivityCounts().total }, { headers: { "Cache-Control": "no-store" } });
}
