/** GET /api/blog-icon/{id} — the avatar of a blog she follows (lib/site-icon). Hers alone, as the list of blogs is. */
import { isAuthed } from "@/lib/auth";
import { blogIcon } from "@/lib/blogs";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const icon = (await isAuthed()) ? blogIcon((await params).id) : null;
  if (!icon) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(icon), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=2592000" } });
}
