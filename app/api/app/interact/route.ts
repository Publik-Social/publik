import { appBody, appError, appGate, webUri } from "@/lib/app-request";
import { boostPost, unboostPost } from "@/lib/boosts";
import { likePost, unlikePost } from "@/lib/likes";

export const runtime = "nodejs";

const ACTIONS = { like: likePost, unlike: unlikePost, boost: boostPost, unboost: unboostPost };

/** POST /api/app/interact — {uri, action: "like" | "unlike" | "boost" | "unboost"} on a post in her stream. */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  const uri = webUri(body.uri);
  const action = typeof body.action === "string" && Object.hasOwn(ACTIONS, body.action) ? (body.action as keyof typeof ACTIONS) : null;
  if (!uri || !action) return appError("unknown action");
  const result = await ACTIONS[action](uri);
  if (result.ok) return Response.json({ ok: true });
  if (result.error === "not-public") return appError("Only public posts can be reposted.", 409);
  return result.error === "unknown-post" ? appError("That post is gone.", 404) : appError("Couldn\u2019t reach their server. Try again.", 502);
}
