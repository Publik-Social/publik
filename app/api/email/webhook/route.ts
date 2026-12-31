import { createHmac, timingSafeEqual } from "node:crypto";
import { emailEnv } from "@/lib/email/config";
import { markUndeliverable } from "@/lib/email/readers";
import { guestUnreachable } from "@/lib/events/guests";
import { memberUnreachable } from "@/lib/groups-by-email";
import { neverInvite } from "@/lib/events/invite";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EVENTS: Record<string, "bounced" | "complained" | "unsubscribed"> = {
  "message.hard_bounced": "bounced",
  "message.spam_complaint": "complained",
  "message.unsubscribed": "unsubscribed",
};
const TOLERANCE_S = 300;

/** "t=<seconds>,v1=<hex>": HMAC-SHA256 of "<t>.<raw body>" with the webhook's secret. */
function signed(header: string | null, body: string, secret: string): boolean {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? "");
  if (!match || Math.abs(Date.now() / 1000 - Number(match[1])) > TOLERANCE_S) return false;
  const expected = createHmac("sha256", secret).update(`${match[1]}.${body}`).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], "hex"));
}

/** POST /api/email/webhook: Lettermint tells us an address bounced, complained or left. */
export async function POST(request: Request) {
  const secret = emailEnv.webhookSecret;
  if (!secret) return new Response("Not found", { status: 404 });
  const body = await request.text();
  if (!signed(request.headers.get("x-lettermint-signature"), body, secret)) return new Response("Bad signature", { status: 401 });
  let event: { event?: unknown; test?: unknown; data?: { recipient?: unknown } };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  // Lettermint's "Send test event" can name a real reader
  if (event.test === true) return Response.json({ ok: true });
  const what = EVENTS[String(event.event)];
  if (what && typeof event.data?.recipient === "string") {
    markUndeliverable(event.data.recipient, what);
    guestUnreachable(event.data.recipient);
    memberUnreachable(event.data.recipient);
    neverInvite(event.data.recipient);
  }
  return Response.json({ ok: true });
}
