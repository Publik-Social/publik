import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { authedRequest } from "@/lib/auth";
import { checkImport, isSource, runningImport, waitingFile } from "@/lib/importing/imports";
import { largestImport } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Substack's download is words and lists; Ghost's and Mastodon's can have every picture and clip in it
const MAX_BYTES = { substack: 1024 ** 3, ghost: 4 * 1024 ** 3, mastodon: 4 * 1024 ** 3 };

class TooLarge extends Error {}

/**
 * POST /api/imports?from=mastodon: a download from another service (Settings > Import).
 * The body is the file itself, streamed to disk. Answers with the import's
 * id; nothing is added until she has seen what's in it.
 */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "login" }, { status: 401 });
  const source = new URL(request.url).searchParams.get("from");
  if (!isSource(source)) return Response.json({ error: "stopped" }, { status: 400 });
  if (runningImport()) return Response.json({ error: "busy" }, { status: 409 });
  if (!request.body) return Response.json({ error: "stopped" }, { status: 400 });
  const max = Math.min(MAX_BYTES[source], largestImport());
  if (Number(request.headers.get("content-length")) > max) return Response.json({ error: "too-large" }, { status: 413 });
  const file = waitingFile();
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      done(size > max ? new TooLarge() : null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(request.body as import("node:stream/web").ReadableStream), limit, createWriteStream(file));
  } catch (error) {
    await rm(file, { force: true });
    if (error instanceof TooLarge) return Response.json({ error: "too-large" }, { status: 413 });
    return Response.json({ error: "stopped" }, { status: 400 });
  }
  const result = await checkImport(source, file);
  return result.ok ? Response.json({ id: result.id }, { status: 201 }) : Response.json({ error: result.error }, { status: 400 });
}
