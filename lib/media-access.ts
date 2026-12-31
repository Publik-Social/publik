/** Who may fetch an uploaded file, and how long it may be cached: the same for the file itself and its copy for emails. */
import { inArchive } from "@/lib/archive";
import { authedRequest } from "@/lib/auth";
import { clientIp } from "@/lib/login-limit";
import { findMedia, inOpenPost } from "@/lib/media";
import { isShortMediaId } from "@/lib/media-id";
import { recordMiss, tooManyMisses } from "@/lib/media-misses";
import { storyOfMedia } from "@/lib/stories";
import { mayViewStoryMedia } from "@/lib/story-access";

export type OpenedMedia = { file: string; mime: string; cacheControl: string };

/** The file on disk, or the answer to send instead. */
export async function openMedia(request: Request, id: string): Promise<OpenedMedia | Response> {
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
  return { file: found.file, mime: found.row.mime, cacheControl };
}
