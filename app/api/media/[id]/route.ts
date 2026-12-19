import { findMedia, deleteMedia } from "@/lib/media";
import { authedRequest } from "@/lib/auth";
import { storyOfMedia } from "@/lib/stories";
import { mayViewStoryMedia } from "@/lib/story-access";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

export const runtime = "nodejs";

/**
 * GET /api/media/[id] — streams an uploaded file. Supports HTTP Range
 * requests so videos seek properly (206 Partial Content).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = findMedia(id);
  if (!found) return new Response("Not found", { status: 404 });
  // story media: her, or a follower's server while the story is live; never cached publicly
  const story = storyOfMedia(id);
  if (story && !(await mayViewStoryMedia(request, story))) return new Response("Not found", { status: 404 });
  const cacheControl = story ? "private, no-store" : "public, max-age=31536000, immutable";

  const size = (await stat(found.file)).size;
  const range = request.headers.get("range");

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      if (start >= size || start > end) {
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      }
      const stream = Readable.toWeb(createReadStream(found.file, { start, end }));
      return new Response(stream as unknown as ReadableStream, {
        status: 206,
        headers: {
          "Content-Type": found.row.mime,
          "Content-Length": String(end - start + 1),
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Accept-Ranges": "bytes",
          "Cache-Control": cacheControl,
        },
      });
    }
  }

  const stream = Readable.toWeb(createReadStream(found.file));
  return new Response(stream as unknown as ReadableStream, {
    headers: {
      "Content-Type": found.row.mime,
      "Content-Length": String(size),
      "Accept-Ranges": "bytes",
      "Cache-Control": cacheControl,
    },
  });
}

/** DELETE /api/media/[id] — removes an uploaded file that isn't attached yet. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const { id } = await params;
  const ok = deleteMedia(id);
  return Response.json({ ok }, { status: ok ? 200 : 409 });
}
