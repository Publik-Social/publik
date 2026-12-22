import { appGate, NO_STORE } from "@/lib/app-request";
import { appActivity, appFollowRequest } from "@/lib/app-feed";
import { listActivity, markActivityRead } from "@/lib/activity";
import { listFollowRequests } from "@/lib/follow-requests";

export const runtime = "nodejs";

/** GET /api/app/activity — replies, mentions, likes, reposts, new followers and waiting requests. Reads nothing. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  return Response.json({ items: appActivity(listActivity()), requests: listFollowRequests().map(appFollowRequest) }, NO_STORE);
}

/** POST /api/app/activity — she has opened it: mark it read. */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  markActivityRead();
  return Response.json({ ok: true });
}
