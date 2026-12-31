/** GET /api/letter/{id}: the picture of a pick (lib/picks), as wide as the text or, with ?square, small. ?face: whose post it is. */
import { pickPicture } from "@/lib/picks";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const asked = new URL(request.url).searchParams;
  const picture = pickPicture((await params).id, asked.has("face") ? "face" : asked.has("square") ? "square" : "picture");
  if (!picture) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(picture), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
}
