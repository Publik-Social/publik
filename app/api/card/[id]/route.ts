/** GET /api/card/{id} — the small copy of a linked page's picture (lib/link-cards). */
import { cardPicture } from "@/lib/link-cards";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const picture = cardPicture((await params).id);
  if (!picture) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(picture), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=604800" } });
}
