import { appBody, appError, appGate, NO_STORE, webUri } from "@/lib/app-request";
import { appConversation } from "@/lib/app-feed";
import { deliverDirect } from "@/federation";
import {
  acceptDirect,
  deleteDirectRequest,
  getDirectSent,
  listConversations,
  listDirectRequests,
  markConversationRead,
  prepareDirectReply,
  prepareDirectTo,
  type DirectPhoto,
} from "@/lib/direct";
import { removeConversation, removeDirect } from "@/lib/direct-delete";
import { appMediaRefs } from "@/lib/app-json";
import { blockActor } from "@/lib/muted";

export const runtime = "nodejs";

/** GET /api/app/messages — direct messages, one conversation per person, and the requests waiting beside them. Reads nothing. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  return Response.json(
    { conversations: listConversations().map((c) => appConversation(c)), requests: listDirectRequests().map((c) => appConversation(c, true)) },
    NO_STORE,
  );
}

const SAY: Record<string, string> = {
  empty: "Write something first.",
  "too-long": "That message is too long.",
  photos: "Those photos can\u2019t be sent. Pick them again.",
  "unknown-message": "That conversation is gone.",
  "unknown-person": "Look them up again before writing to them.",
  hidden: "You\u2019ve muted or blocked them. Undo that in Settings to write to them.",
  unreachable: "Private messages don\u2019t reach that account.",
};

/**
 * POST /api/app/messages — one of
 *   {action: "send", to, body, media}  write to that person only; {replyTo} instead of {to} answers a message
 *   {action: "retry", id}              send one of hers again after it failed
 *   {action: "read", actor}            she has opened the conversation
 *   {action: "delete", from, id, hereOnly}  one message; from: "me" | "them"
 *   {action: "delete-all", actor, hereOnly} the conversation
 *   {action: "accept" | "decline" | "block", actor}  a request
 * Deleting hers is asked of their server first: 409 {error, unreachable: true}
 * when it doesn't answer, and `hereOnly` then deletes it only here.
 */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  const actor = webUri(body.actor);
  const done = () => Response.json({ ok: true });
  const deleted = (r: { ok: boolean }) =>
    r.ok ? done() : Response.json({ error: "Their server didn\u2019t answer, so nothing is deleted yet.", unreachable: true }, { status: 409 });
  switch (body.action) {
    case "send": {
      if (typeof body.body !== "string") return appError("unknown message");
      const photos: DirectPhoto[] = appMediaRefs(body.media).map((m) => ({ id: m.id, alt: m.alt_text ?? null, width: m.width ?? null, height: m.height ?? null }));
      const to = webUri(body.to);
      const prepared = to
        ? prepareDirectTo(to, body.body, photos)
        : typeof body.replyTo === "string"
          ? prepareDirectReply(body.replyTo, body.body, photos)
          : ({ ok: false, error: "unknown-person" } as const);
      if (!prepared.ok) return appError(SAY[prepared.error] ?? "That message can\u2019t be sent.");
      const delivered = await deliverDirect(prepared.id);
      const sent = getDirectSent(prepared.id);
      if (sent) markConversationRead(sent.to_actor);
      return Response.json({ ok: true, delivered }, { status: 201 });
    }
    case "retry": {
      const message = typeof body.id === "string" ? getDirectSent(body.id) : null;
      if (!message || message.delivery_state !== "failed") return appError("nothing to retry", 409);
      return Response.json({ ok: true, delivered: await deliverDirect(message.id) });
    }
    case "delete":
      if (typeof body.id !== "string" || (body.from !== "me" && body.from !== "them")) return appError("unknown message");
      return deleted(await removeDirect(body.from, body.id, body.hereOnly === true));
    case "read":
    case "delete-all":
    case "accept":
    case "decline":
    case "block":
      if (!actor) return appError("unknown person");
      if (body.action === "delete-all") return deleted(await removeConversation(actor, body.hereOnly === true));
      if (body.action === "read") markConversationRead(actor);
      else if (body.action === "accept") acceptDirect(actor);
      else if (body.action === "decline") deleteDirectRequest(actor);
      else await blockActor(actor);
      return done();
    default:
      return appError("unknown action");
  }
}
