import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { revalidatePath } from "next/cache";
import { authedRequest } from "@/lib/auth";
import { NoList, listTexts } from "@/lib/email/reader-list";
import { waitingFile } from "@/lib/importing/imports";
import { largestImport } from "@/lib/storage";
import { addSubstackList, broughtAt, type ListResult } from "@/lib/support/moved";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 1024 ** 3;

/**
 * POST /api/support/substack-list: the list of paid subscribers from
 * Substack, or its whole export (Manage > Support > From Substack). The body
 * is the file, which is deleted again straight away. No email goes out.
 */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "login" }, { status: 401 });
  // first those in Stripe, so that we know who isn't
  if (!broughtAt()) return Response.json({ error: "first" }, { status: 409 });
  if (!request.body) return Response.json({ error: "no-list" }, { status: 400 });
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
    let result: ListResult | null = null;
    for await (const text of listTexts(file)) if ((result = addSubstackList(text))) break;
    if (!result) return Response.json({ error: "no-list" }, { status: 400 });
    revalidatePath("/manage/support");
    return Response.json(result);
  } catch (error) {
    if (error instanceof NoList) return Response.json({ error: "no-list" }, { status: 400 });
    throw error;
  } finally {
    await rm(file, { force: true });
  }
}
