import { appBody, appError, appGate, NO_STORE, webUri } from "@/lib/app-request";
import { appConversation } from "@/lib/app-feed";
import { deliverDirect } from "@/federation";
import { getDirectSent, listConversations, markConversationRead, prepareDirectReply } from "@/lib/direct";

export const runtime = "nodejs";

/** GET /api/app/messages — direct messages, one conversation per person. Reads nothing. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  return Response.json({ conversations: listConversations().map(appConversation) }, NO_STORE);
}

/**
 * POST /api/app/messages — one of
 *   {action: "send", replyTo, body}  answer their newest message, to that person only
 *   {action: "retry", id}            send one of hers again after it failed
 *   {action: "read", actor}          she has opened the conversation
 */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  switch (body.action) {
    case "send": {
      if (typeof body.replyTo !== "string" || typeof body.body !== "string") return appError("unknown message");
      const prepared = prepareDirectReply(body.replyTo, body.body);
      if (!prepared.ok) {
        const say: Record<string, string> = { empty: "Write something first.", "too-long": "That message is too long.", "unknown-message": "That conversation is gone." };
        return appError(say[prepared.error] ?? "That message can’t be sent.");
      }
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
    case "read": {
      const actor = webUri(body.actor);
      if (!actor) return appError("unknown person");
      markConversationRead(actor);
      return Response.json({ ok: true });
    }
    default:
      return appError("unknown action");
  }
}
