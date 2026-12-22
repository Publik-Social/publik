import { countDownload } from "@/lib/podcast-downloads";
import { authedRequest } from "@/lib/auth";
import { audioOf } from "@/lib/podcast";
import { findMedia } from "@/lib/media";
import { getPost } from "@/lib/posts";
import { serveFile } from "@/lib/serve-file";

export const runtime = "nodejs";

/** A public episode's sound, for podcast apps and our own player. The file name's ending tells apps what it is. */
async function serve(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const m = /^([\w-]+)\.(mp3|m4a)$/.exec((await params).file);
  const post = m && getPost(m[1]);
  const found = post?.kind === "episode" && post.published_at && post.visibility === "public" ? findMedia(audioOf(post)?.id ?? "") : null;
  if (!post || !found) return new Response("Not found", { status: 404 });
  const response = await serveFile(request, found.file, { mime: found.row.mime, cacheControl: "public, max-age=86400" });
  if (request.method === "GET" && response.ok && !(await authedRequest(request))) countDownload(post.id, request);
  return response;
}

export const GET = serve;
export const HEAD = serve;
