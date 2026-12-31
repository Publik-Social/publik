import { authedRequest } from "@/lib/auth";
import { deleteMedia } from "@/lib/media";
import { openMedia } from "@/lib/media-access";
import { serveFile } from "@/lib/serve-file";
import { pageCopy } from "@/lib/small-copy";

export const runtime = "nodejs";

/**
 * GET /api/media/[id] — streams an uploaded file. Supports HTTP Range
 * requests so videos and episodes seek properly (206 Partial Content).
 * A large picture goes out as a smaller copy (lib/small-copy).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const media = await openMedia(request, id);
  if (media instanceof Response) return media;
  const copy = await pageCopy(id, media);
  return serveFile(request, copy.file, { ...copy, cacheControl: media.cacheControl });
}

/** DELETE /api/media/[id] — removes an uploaded file that isn't attached yet. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const { id } = await params;
  const ok = deleteMedia(id);
  return Response.json({ ok }, { status: ok ? 200 : 409 });
}
