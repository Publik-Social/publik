import { config } from "@/lib/config";
import { finishJoin } from "@/lib/mastodon-join";

export const runtime = "nodejs";

/** Back from "Sign in with Mastodon": their server follows the group, then the visitor lands on the group page. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await finishJoin(
    url.searchParams.get("code"),
    url.searchParams.get("state"),
    (groupId) => new URL(`/users/${groupId}`, config.origin).href,
    url.searchParams.get("error"),
  );
  const back = new URL(result.groupId ? `/groups/${result.groupId}` : "/", config.origin);
  if ("outcome" in result) back.searchParams.set("joined", result.outcome);
  else back.searchParams.set("join_error", result.error);
  back.hash = "join";
  return Response.redirect(back.href, 303);
}
