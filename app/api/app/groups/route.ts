import { appGate, NO_STORE } from "@/lib/app-request";
import { groupRule } from "@/lib/group-audience";
import { groupCover, isMembersOnly, listGroups } from "@/lib/groups";
import { myMemberships } from "@/lib/joined-groups";

export const runtime = "nodejs";

/** GET /api/app/groups — the Groups section of her page: the ones she runs, and the ones she's in on other servers. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  return Response.json(
    {
      own: listGroups().map((g) => ({ id: g.id, name: g.name, summary: g.summary, cover: groupCover(g)?.url ?? null, membersOnly: isMembersOnly(g), href: `/groups/${g.id}` })),
      joined: myMemberships().map((g) => ({ uri: g.actorUri, handle: g.handle, name: g.name || g.handle, membersOnly: g.private, waiting: g.waiting, rule: groupRule(g) })),
    },
    NO_STORE,
  );
}
