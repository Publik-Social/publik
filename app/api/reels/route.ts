import { isAuthed } from "@/lib/auth";
import { moreReels } from "@/lib/reels";
import { requestClock } from "@/lib/relative";

export const runtime = "nodejs";

/** GET /api/reels?before=<cursor> — older reels for the Reels tab. Visitors get the public ones only. */
export async function GET(request: Request) {
  const visitor = !(await isAuthed());
  const page = moreReels(new URL(request.url).searchParams.get("before") ?? "", { visitor, now: requestClock() });
  if (!page) return Response.json({ error: "bad cursor" }, { status: 400 });
  return Response.json(page, { headers: { "Cache-Control": "private, no-store" } });
}
