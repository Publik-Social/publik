/** GET /r/{id}/face: the picture a reader gave with their introduction. */
import { isAuthed } from "@/lib/auth";
import { introductionFace } from "@/lib/introductions";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const writer = await isAuthed();
  const picture = introductionFace((await params).id, writer);
  if (!picture) return new Response("Not found", { status: 404 });
  // an hour, so it's soon gone when the introduction is
  return new Response(Buffer.from(picture), { headers: { "Content-Type": "image/jpeg", "Cache-Control": writer ? "private, no-store" : "public, max-age=3600" } });
}
