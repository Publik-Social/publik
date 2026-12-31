import { after } from "next/server";
import { appGate, NO_STORE } from "@/lib/app-request";
import { appThreads } from "@/lib/app-feed";
import { appActivityCount } from "@/lib/activity";
import { fetchActorCards, withAvatars } from "@/lib/actor-cards";
import { listFollowing, listStreamThreaded, unreadCount } from "@/lib/social";
import { countArticleDrafts } from "@/lib/articles";
import { firstPost } from "@/lib/first-post";
import { postAudience } from "@/lib/group-audience";
import { groupOfPost, myGroups, ownGroups } from "@/lib/joined-groups";
import { defaultVisibility } from "@/lib/privacy";
import { feedVisit } from "@/lib/visit";

export const runtime = "nodejs";

/** GET /api/app/following — what people she follows posted: the web's Following column, as threads. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const since = feedVisit();
  const followed = listFollowing().filter((p) => p.state === "accepted").map((p) => p.actor_uri);
  const { rows, missing } = withAvatars(listStreamThreaded(new Set([...followed, ...ownGroups().map((g) => g.actorUri)]), [], (uri) => groupOfPost(uri) != null));
  if (missing.length > 0) after(() => fetchActorCards(missing).then(() => undefined));
  return Response.json(
    {
      threads: appThreads(rows, since),
      followingCount: followed.length,
      /** for the post form on top: who it goes to, the groups it can go to instead, drafts waiting, and help with the first one */
      form: {
        audience: defaultVisibility(),
        groups: myGroups().map((g) => ({ uri: g.actorUri, name: g.name || g.handle, membersOnly: g.private, audience: postAudience(g) })),
        drafts: countArticleDrafts(),
        first: firstPost(),
      },
      badges: { messages: unreadCount(), activity: appActivityCount() },
    },
    NO_STORE,
  );
}
