import { appError, appGate, NO_STORE } from "@/lib/app-request";
import { appPerson } from "@/lib/app-feed";
import { findRecipient, messagePeople } from "@/lib/new-message";

export const runtime = "nodejs";

/**
 * GET /api/app/messages/people — whom she can write to: people she follows
 * and her readers. With ?to=<address>, anyone else at that address: looked
 * up, so a first message can be sent to them.
 */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const to = new URL(request.url).searchParams.get("to")?.trim().slice(0, 2000);
  if (!to) return Response.json({ people: messagePeople().map((p) => appPerson(p.uri, p.name, p.handle, p.avatar)) }, NO_STORE);
  const found = await findRecipient(to);
  if ("problem" in found) return appError(found.problem, 404);
  const p = found.person;
  return Response.json({ people: [appPerson(p.actorUri, p.name, p.handle, p.avatar)] }, NO_STORE);
}
