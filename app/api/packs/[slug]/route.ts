/**
 * Her starter pack as JSON, so another Publik can open it from its link
 * (lib/starter-packs fetchRemotePack) and follow everyone in it. Public,
 * like the pack's page.
 */
import { config } from "@/lib/config";
import { getMyPack, packJson } from "@/lib/starter-packs";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const pack = getMyPack((await params).slug);
  if (!pack) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(packJson(pack, { handle: config.displayHandle, name: config.actorName }), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" },
  });
}
