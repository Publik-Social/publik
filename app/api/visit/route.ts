/**
 * POST /api/visit { page, referrer }: a page was opened (components/visit-counter).
 * 202 when it's passed on to her Plausible (lib/plausible.ts), 204 when it
 * isn't counted.
 */
import { after } from "next/server";
import { isAuthed } from "@/lib/auth";
import { countVisit } from "@/lib/plausible";

const MAX_BYTES = 8 * 1024;
const uncounted = () => new Response(null, { status: 204 });

export async function POST(request: Request) {
  // only her own pages, as far as a browser can tell us
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return uncounted();
  if (await isAuthed()) return uncounted();
  const text = await request.text();
  if (text.length > MAX_BYTES) return uncounted();
  let body: { page?: unknown; referrer?: unknown } | null;
  try {
    body = JSON.parse(text);
  } catch {
    return uncounted();
  }
  const pass = countVisit(body?.page, body?.referrer, new Headers(request.headers));
  if (!pass) return uncounted();
  after(pass);
  return new Response(null, { status: 202 });
}
