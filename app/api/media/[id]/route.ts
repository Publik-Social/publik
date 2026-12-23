import { authedRequest } from "@/lib/auth";
import { deleteMedia } from "@/lib/media";
import { openMedia } from "@/lib/media-access";
import { serveFile } from "@/lib/serve-file";

export const runtime = "nodejs";

/**
 * GET /api/media/[id] — streams an uploaded file. Supports HTTP Range
 * requests so videos and episodes seek properly (206 Partial Content).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const media = await openMedia(request, (await params).id);
  return media instanceof Response ? media : serveFile(request, media.file, media);
}

/** DELETE /api/media/[id] — removes an uploaded file that isn't attached yet. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const { id } = await params;
  const ok = deleteMedia(id);
  return Response.json({ ok }, { status: ok ? 200 : 409 });
}
