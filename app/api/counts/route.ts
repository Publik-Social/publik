/**
 * The header badges' numbers, for the minute poll (components/live-counts):
 * unread direct messages and new things in Activity. The pen's sheet asks
 * here too, for the essay drafts waiting. Signed in only.
 */
import { authedRequest } from "@/lib/auth";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { countArticleDrafts } from "@/lib/articles";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  return Response.json({ unread: unreadCount(), activity: unreadActivityCounts().total, drafts: countArticleDrafts() }, { headers: { "Cache-Control": "no-store" } });
}
