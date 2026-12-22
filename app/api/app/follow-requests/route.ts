import { appBody, appError, appGate, webUri } from "@/lib/app-request";
import { followReplyDeps } from "@/federation";
import { followHandle } from "@/lib/follow";
import { decideFollowRequest } from "@/lib/follow-requests";

export const runtime = "nodejs";

/** POST /api/app/follow-requests — {actor, decision: "accept" | "accept-follow" | "reject"}. */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  const actor = webUri(body.actor);
  const decision = body.decision;
  if (!actor || (decision !== "accept" && decision !== "accept-follow" && decision !== "reject")) return appError("unknown request");
  let answered = false;
  try {
    answered = await decideFollowRequest(actor, decision === "reject" ? "reject" : "accept", followReplyDeps());
  } catch (error) {
    console.error("[follow-requests] answer failed:", error);
    return appError("Couldn\u2019t reach their server. The request is still here.", 502);
  }
  // they are a follower now either way; a failed follow back shows as a Follow back button
  if (answered && decision === "accept-follow") {
    const r = await followHandle(actor);
    if (!r.ok) console.error("[follow-requests] follow back failed:", r.error, r.detail ?? "");
  }
  return Response.json({ ok: answered });
}
