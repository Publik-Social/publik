/**
 * Send a file from disk, whole or in part. Players ask for ranges to jump
 * around in a clip or an episode, and podcast apps to pick up a download
 * where it stopped.
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { fileRobots } from "@/lib/found";

/** The bytes a Range header asks for; null = send everything, "bad" = nothing there. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | "bad" {
  // several ranges at once are allowed to be answered with the whole file
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  // "bytes=-500" is the last 500 bytes
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start >= size || start > end ? "bad" : { start, end };
}

export async function serveFile(
  request: Request,
  file: string,
  { mime, cacheControl }: { mime: string; cacheControl: string },
): Promise<Response> {
  const { size, mtime } = await stat(file);
  // whole seconds, as the Last-Modified header has them
  const modified = Math.floor(mtime.getTime() / 1000) * 1000;
  const etag = `"${size.toString(36)}-${modified.toString(36)}"`;
  const headers: Record<string, string> = {
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    ETag: etag,
    "Last-Modified": new Date(modified).toUTCString(),
  };
  const robots = fileRobots(!cacheControl.startsWith("private"));
  if (robots) headers["X-Robots-Tag"] = robots;
  // a download continued after the file changed starts over
  const ifRange = request.headers.get("if-range");
  const range = ifRange && ifRange !== etag && ifRange !== headers["Last-Modified"] ? null : parseRange(request.headers.get("range"), size);
  if (range === "bad") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  if (range) headers["Content-Range"] = `bytes ${range.start}-${range.end}/${size}`;
  headers["Content-Length"] = String(range ? range.end - range.start + 1 : size);
  const body =
    request.method === "HEAD" || size === 0 ? null : (Readable.toWeb(createReadStream(file, range ?? undefined)) as unknown as ReadableStream);
  return new Response(body, { status: range ? 206 : 200, headers });
}
