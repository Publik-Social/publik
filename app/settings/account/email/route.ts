import { isAuthed } from "@/lib/auth";
import { checkCommunity, communityOffer } from "@/lib/community";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * "Change" on the email address in Settings > Account, on a hosted copy: over
 * to the owner's account page at the host. Asked for now, because that page
 * gets a new link when the email address changes.
 */
export async function GET() {
  const to = (location: string) => new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
  if (!(await isAuthed())) return to(`${config.origin}/login`);
  await checkCommunity();
  const offer = communityOffer();
  // the plan page says so when the host can't be reached
  return to(offer ? offer.url.replace(/(#.*)?$/, "#email") : `${config.origin}/settings/plan`);
}
