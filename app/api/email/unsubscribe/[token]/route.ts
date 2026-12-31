import { leave } from "@/lib/email/readers";
import { siteOrigin } from "@/lib/email/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

/** The "Unsubscribe" button mail apps show themselves (one-click, RFC 8058). */
export async function POST(_request: Request, { params }: Props) {
  const { token } = await params;
  return new Response(null, { status: leave(token) ? 200 : 404 });
}

/** Someone opened the address: show the page with a button, since link checkers open links too. */
export async function GET(_request: Request, { params }: Props) {
  const { token } = await params;
  return Response.redirect(`${siteOrigin()}/email/unsubscribe/${encodeURIComponent(token)}`, 302);
}
