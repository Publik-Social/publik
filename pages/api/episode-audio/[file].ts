import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import type { NextApiRequest, NextApiResponse } from "next";
import { authedRequest } from "@/lib/auth";
import { findMedia } from "@/lib/media";
import { audioOf } from "@/lib/podcast";
import { countDownload } from "@/lib/podcast-downloads";
import { getPost } from "@/lib/posts";
import { serveFile } from "@/lib/serve-file";

/**
 * A public episode's sound, at /podcast/audio/{id}.mp3 (next.config), for
 * podcast apps and our own player. It is a Pages API route on purpose:
 * Next takes Content-Length off everything a route handler sends, and
 * podcast apps read the length before they download.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).setHeader("Allow", "GET, HEAD").end();
  const m = /^([\w-]+)\.(mp3|m4a)$/.exec(String(req.query.file));
  const post = m && getPost(m[1]);
  const found = post?.kind === "episode" && post.published_at && post.visibility === "public" ? findMedia(audioOf(post)?.id ?? "") : null;
  if (!post || !found) return res.status(404).send("Not found");

  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (value != null) headers.set(name, String(value));
  const request = new Request("http://localhost/", { method: req.method, headers });
  const response = await serveFile(request, found.file, { mime: found.row.mime, cacheControl: "public, max-age=86400" });
  if (req.method === "GET" && response.ok && !(await authedRequest(request))) countDownload(post.id, request);

  res.status(response.status);
  response.headers.forEach((value, name) => res.setHeader(name, value));
  if (!response.body) return res.end();
  // a listener who stops halfway closes the connection: nothing to report
  await pipeline(Readable.fromWeb(response.body as ReadableStream), res).catch(() => {});
}

// the file is far larger than what Next expects an API route to send
export const config = { api: { responseLimit: false, externalResolver: true } };
