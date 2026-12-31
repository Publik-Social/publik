import { appBody, appError, appGate, NO_STORE, webUri } from "@/lib/app-request";
import { appPerson } from "@/lib/app-feed";
import { followHandle, unfollowHandle } from "@/lib/follow";
import { listFollowers } from "@/lib/followers";
import { blockActor, muteActor, unmuteActor } from "@/lib/muted";
import { listFollowing } from "@/lib/social";

export const runtime = "nodejs";

/** GET /api/app/people — who she follows and who follows her. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  return Response.json(
    {
      following: listFollowing().map((p) => appPerson(p.actor_uri, p.name, p.handle, p.avatar ?? null, p.state)),
      followers: listFollowers().map((p) => appPerson(p.actor_uri, p.name, p.handle, p.avatar, p.back)),
    },
    NO_STORE,
  );
}

/**
 * POST /api/app/people — {action, target}. Follow takes an address
 * ("@name@place", a profile link) or an actor's address; the rest an actor's address.
 */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  if (body.action === "follow") {
    const target = typeof body.target === "string" ? body.target.trim().slice(0, 2000) : "";
    const r = target ? await followHandle(target) : null;
    if (r?.ok) return Response.json({ ok: true, state: r.state === "accepted" ? "accepted" : "pending" });
    if (!r || r.error === "invalid") return appError("That doesn\u2019t look like a full username. Try @name@example.com.");
    return r.error === "lookup" ? appError("Nobody found with that username.", 404) : appError("Couldn\u2019t reach their server. Try again.", 502);
  }
  const actor = webUri(body.target);
  if (!actor) return appError("unknown person");
  switch (body.action) {
    case "unfollow":
      await unfollowHandle(actor);
      break;
    case "mute":
      muteActor(actor);
      break;
    case "block":
      await blockActor(actor);
      break;
    case "unmute":
      await unmuteActor(actor);
      break;
    default:
      return appError("unknown action");
  }
  return Response.json({ ok: true, state: "none" });
}
