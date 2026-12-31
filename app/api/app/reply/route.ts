import { appBody, appError, appGate, webUri } from "@/lib/app-request";
import { deliver } from "@/lib/deliver";
import { prepareReply } from "@/lib/reply";

export const runtime = "nodejs";

/** POST /api/app/reply — {uri, body}: a reply to a post in her stream, stored as her note and delivered like any post. */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  const uri = webUri(body.uri);
  if (!uri || typeof body.body !== "string") return appError("unknown post");
  const prepared = await prepareReply(uri, body.body);
  if (!prepared.ok) {
    const say = { empty: "Write something first.", "too-long": "That reply is too long.", "unknown-post": "That post is gone.", "no-author": "Couldn\u2019t find who wrote that post.", "left-group": "You\u2019re not in that group any more." };
    return appError(say[prepared.error]);
  }
  return Response.json({ ok: true, delivered: await deliver(prepared.postId) }, { status: 201 });
}
