import { findMedia, deleteMedia, inOpenPost } from "@/lib/media";
import { inArchive } from "@/lib/archive";
import { authedRequest } from "@/lib/auth";
import { storyOfMedia } from "@/lib/stories";
import { mayViewStoryMedia } from "@/lib/story-access";
import { serveFile } from "@/lib/serve-file";
import { isShortMediaId } from "@/lib/media-id";
import { clientIp } from "@/lib/login-limit";
import { recordMiss, tooManyMisses } from "@/lib/media-misses";

export const runtime = "nodejs";

/**
 * GET /api/media/[id] — streams an uploaded file. Supports HTTP Range
 * requests so videos and episodes seek properly (206 Partial Content).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const short = isShortMediaId(id);
  const ip = clientIp(request.headers);
  if (short && tooManyMisses(ip)) return new Response("Too many requests", { status: 429 });
  const found = findMedia(id);
  if (!found) {
    if (short) recordMiss(ip);
    return new Response("Not found", { status: 404 });
  }
  // story media: her, or a follower's server while the story is live; never cached publicly
  const story = storyOfMedia(id);
  if (story && !(await mayViewStoryMedia(request, story))) return new Response("Not found", { status: 404 });
  const archived = inArchive(id);
  if (archived && !(await authedRequest(request))) return new Response("Not found", { status: 404 });
  // pictures in a followers-only or unpublished post stay out of shared caches
  const cacheControl = story || archived
    ? "private, no-store"
    : inOpenPost(id)
      ? "public, max-age=31536000, immutable"
      : "private, max-age=3600";

  return serveFile(request, found.file, { mime: found.row.mime, cacheControl });
}

/** DELETE /api/media/[id] — removes an uploaded file that isn't attached yet. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const { id } = await params;
  const ok = deleteMedia(id);
  return Response.json({ ok }, { status: ok ? 200 : 409 });
}
