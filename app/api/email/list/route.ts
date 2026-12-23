import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { revalidatePath } from "next/cache";
import { authedRequest } from "@/lib/auth";
import { emailConnected } from "@/lib/email/config";
import { NoList, readListFile } from "@/lib/email/reader-list";
import { addList, checkList } from "@/lib/email/readers";
import { waitingFile } from "@/lib/importing/imports";
import { largestImport } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Substack's download has every essay in it too
const MAX_BYTES = 1024 ** 3;

/**
 * POST /api/email/list: a list of subscribers from another service (Manage >
 * Essays by email). The body is the file. Answers with what's in it and adds
 * nothing; the page sends the same file again with ?add=1 once she has said
 * that these people signed up themselves. The file is deleted both times.
 */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "login" }, { status: 401 });
  if (!emailConnected()) return Response.json({ error: "off" }, { status: 409 });
  if (!request.body) return Response.json({ error: "stopped" }, { status: 400 });
  const max = Math.min(MAX_BYTES, largestImport());
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      done(size > max ? new Error("too large") : null, chunk);
    },
  });
  const file = waitingFile();
  try {
    try {
      await pipeline(Readable.fromWeb(request.body as import("node:stream/web").ReadableStream), limit, createWriteStream(file));
    } catch {
      return Response.json({ error: size > max ? "too-large" : "stopped" }, { status: size > max ? 413 : 400 });
    }
    const list = await readListFile(file);
    if (new URL(request.url).searchParams.get("add") === "1") {
      const result = addList(list.people);
      revalidatePath("/manage/email");
      return Response.json(result, { status: 201 });
    }
    const { fresh, here, left } = checkList(list.people);
    return Response.json({ fresh: fresh.length, here, left: left + list.stopped, unreadable: list.unreadable });
  } catch (error) {
    if (error instanceof NoList) return Response.json({ error: "no-list" }, { status: 400 });
    throw error;
  } finally {
    await rm(file, { force: true });
  }
}
