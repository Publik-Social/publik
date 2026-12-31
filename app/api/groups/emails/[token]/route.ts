import { stopEmails } from "@/lib/groups-by-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The "Unsubscribe" button mail apps show themselves (one-click, RFC 8058): no more emails, still a member. */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  return new Response(null, { status: stopEmails((await params).token) ? 200 : 404 });
}

/** Someone opened the address: that alone changes nothing, since link checkers open links too. */
export function GET() {
  return new Response("Use the link at the end of the email to choose how often you get them.", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
