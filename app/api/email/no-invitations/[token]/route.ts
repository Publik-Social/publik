import { stopInvitations } from "@/lib/events/invite";
import { siteOrigin } from "@/lib/email/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

/** The "Unsubscribe" button mail apps show themselves on an invitation (one-click, RFC 8058). */
export async function POST(_request: Request, { params }: Props) {
  const { token } = await params;
  return new Response(null, { status: stopInvitations(token) ? 200 : 404 });
}

/** Someone opened the address: show the page with a button, since link checkers open links too. */
export async function GET(_request: Request, { params }: Props) {
  const { token } = await params;
  return Response.redirect(`${siteOrigin()}/email/no-invitations/${encodeURIComponent(token)}`, 302);
}
