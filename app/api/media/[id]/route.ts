import { findMedia, deleteMedia } from "@/lib/media";
import { authedRequest } from "@/lib/auth";
import { storyOfMedia } from "@/lib/stories";
import { mayViewStoryMedia } from "@/lib/story-access";
import { serveFile } from "@/lib/serve-file";

export const runtime = "nodejs";

/**
 * GET /api/media/[id] — streams an uploaded file. Supports HTTP Range
 * requests so videos and episodes seek properly (206 Partial Content).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = findMedia(id);
  if (!found) return new Response("Not found", { status: 404 });
  // story media: her, or a follower's server while the story is live; never cached publicly
  const story = storyOfMedia(id);
  if (story && !(await mayViewStoryMedia(request, story))) return new Response("Not found", { status: 404 });
  const cacheControl = story ? "private, no-store" : "public, max-age=31536000, immutable";

  return serveFile(request, found.file, { mime: found.row.mime, cacheControl });
}

/** DELETE /api/media/[id] — removes an uploaded file that isn't attached yet. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const { id } = await params;
  const ok = deleteMedia(id);
  return Response.json({ ok }, { status: ok ? 200 : 409 });
}
