import { createWriteStream } from "node:fs";
import { access, rm } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { authedRequest } from "@/lib/auth";
import { checkImport, DATA_DIR, inParts, isSource, isWaitingFile, runningImport, waitingFile } from "@/lib/importing/imports";
import { formatBytes, largestImport } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Substack's and WordPress's downloads are words and lists; Ghost's, Mastodon's and X's can have every picture and clip in it
const MAX_BYTES = { substack: 1024 ** 3, wordpress: 1024 ** 3, ghost: 4 * 1024 ** 3, mastodon: 4 * 1024 ** 3, instagram: 12 * 1024 ** 3, x: 4 * 1024 ** 3, facebook: 12 * 1024 ** 3 };

class TooLarge extends Error {}

/**
 * POST /api/imports?from=mastodon: a download from another service (Settings > Import).
 * The body is the file itself, streamed to disk. Answers with the import's
 * id; nothing is added until she has seen what's in it.
 *
 * Instagram and Facebook can hand out several files. Each but the last is sent with
 * &more=1 and answered with its name; the last names the others in &with=.
 * &archived=1 with the last: her archived posts too.
 */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "login" }, { status: 401 });
  const asked = new URL(request.url).searchParams;
  const source = asked.get("from");
  if (!isSource(source)) return Response.json({ error: "stopped" }, { status: 400 });
  if (runningImport()) return Response.json({ error: "busy" }, { status: 409 });
  const others = inParts(source) ? asked.getAll("with").slice(0, 50) : [];
  if (!others.every(isWaitingFile)) return Response.json({ error: "stopped" }, { status: 400 });
  const before = others.map((name) => path.join(DATA_DIR, name));
  if (!request.body) return Response.json({ error: "stopped" }, { status: 400 });
  const max = Math.min(MAX_BYTES[source], largestImport());
  if (Number(request.headers.get("content-length")) > max) return Response.json({ error: "too-large", room: formatBytes(max) }, { status: 413 });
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
    if (error instanceof TooLarge) return Response.json({ error: "too-large", room: formatBytes(max) }, { status: 413 });
    return Response.json({ error: "stopped" }, { status: 400 });
  }
  if (inParts(source) && asked.get("more")) return Response.json({ part: path.basename(file) }, { status: 201 });
  const there = await Promise.all(before.map((f) => access(f).then(() => true, () => false)));
  if (there.includes(false)) return Response.json({ error: "stopped" }, { status: 400 });
  const result = await checkImport(source, [...before, file], source === "instagram" && asked.get("archived") === "1");
  return result.ok ? Response.json({ id: result.id }, { status: 201 }) : Response.json({ error: result.error }, { status: 400 });
}
