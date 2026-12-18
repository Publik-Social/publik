import { findMedia, deleteMedia } from "@/lib/media";
import { readFile } from "node:fs/promises";

export const runtime = "nodejs";

/** GET /api/media/[id] — streams an uploaded image. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = findMedia(id);
  if (!found) return new Response("Not found", { status: 404 });
  const data = await readFile(found.file);
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": found.row.mime, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}

/** DELETE /api/media/[id] — removes an uploaded image that isn't attached yet. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ok = deleteMedia(id);
  return Response.json({ ok }, { status: ok ? 200 : 409 });
}
