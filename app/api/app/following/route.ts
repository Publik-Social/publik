import { after } from "next/server";
import { appGate, NO_STORE } from "@/lib/app-request";
import { appThreads } from "@/lib/app-feed";
import { unreadActivityCounts } from "@/lib/activity";
import { fetchActorCards, withAvatars } from "@/lib/actor-cards";
import { listFollowing, listStreamThreaded, unreadCount } from "@/lib/social";
import { feedVisit } from "@/lib/visit";

export const runtime = "nodejs";

/** GET /api/app/following — what people she follows posted: the web's Following column, as threads. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const since = feedVisit();
  const followed = listFollowing().filter((p) => p.state === "accepted").map((p) => p.actor_uri);
  const { rows, missing } = withAvatars(listStreamThreaded(new Set(followed)));
  if (missing.length > 0) after(() => fetchActorCards(missing).then(() => undefined));
  return Response.json(
    {
      threads: appThreads(rows, since),
      followingCount: followed.length,
      badges: { messages: unreadCount(), activity: unreadActivityCounts().total },
    },
    NO_STORE,
  );
}
