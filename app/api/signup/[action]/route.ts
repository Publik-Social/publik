import { timingSafeEqual } from "node:crypto";
import { site } from "@/lib/site";
import { all, byAddress, events, update, log } from "@/lib/signup/store";
import { markReady } from "@/lib/signup/billing";
import { daily } from "@/lib/signup/daily";

/**
 * For cron and scripts, with `Authorization: Bearer $SIGNUP_SECRET`:
 *   POST /api/signup/daily                           once a day
 *   POST /api/signup/ready    address=…&code=…       after setting a Publik up
 *   POST /api/signup/deleted  address=…              after deleting one
 *   POST /api/signup/list                            all signups
 * Anna can do the same at /settings/signups.
 */
function authorized(req: Request) {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${site.secret}`);
  return site.secret.length >= 16 && given.length === want.length && timingSafeEqual(given, want);
}

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  if (!site.enabled) return new Response(null, { status: 404 });
  if (!authorized(req)) return new Response("unauthorized", { status: 401 });
  const { action } = await params;
  const form = new URLSearchParams(await req.text());
  const find = () => byAddress(String(form.get("address") ?? "").toLowerCase());

  if (action === "daily") {
    const at = form.get("at"); // for tests: pretend it's another day
    return Response.json({ done: await daily(at ? new Date(at) : new Date()) });
  }
  if (action === "list") {
    return Response.json(all("SELECT * FROM signups ORDER BY id DESC").map((s) => ({ ...s, token: undefined })));
  }
  const s = find();
  if (!s) return new Response("no such address", { status: 404 });
  if (action === "ready") {
    const code = form.get("code");
    if (!code) return new Response("code missing", { status: 400 });
    if (s.status !== "waiting") return new Response(`${s.address} is ${s.status}`, { status: 409 });
    await markReady(s, code);
    return Response.json({ ok: true });
  }
  if (action === "deleted") {
    update(s.id, { status: "deleted" });
    log(s.id, "deleted");
    return Response.json({ ok: true });
  }
  if (action === "show") return Response.json({ ...s, token: undefined, events: events(s.id) });
  return new Response("unknown action", { status: 404 });
}
