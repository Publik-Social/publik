import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { headers } from "next/headers";
import { UPLOAD_DIR } from "@/db/client";
import { importArchive } from "@/lib/import";
import { clientIp, loginBlocked, recordFailedLogin } from "@/lib/login-limit";
import { needsSetup, recordOrigin, setupCodeMatches } from "@/lib/setup";
import { originFromHeaders } from "@/lib/request-origin";
import { largestImport } from "@/lib/storage";

class TooLarge extends Error {}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/import: the setup screen's "Start from a download". The body is
 * the .tar file itself (not a form), so a large download streams to disk
 * instead of into memory. Open only until the install has an owner.
 */
export async function POST(request: Request) {
  if (!needsSetup()) return Response.json({ error: "taken" }, { status: 409 });
  const ip = clientIp(await headers());
  if (loginBlocked(ip)) return Response.json({ error: "wait" }, { status: 429 });
  if (!setupCodeMatches(request.headers.get("x-setup-code") ?? "")) {
    recordFailedLogin(ip);
    return Response.json({ error: "code" }, { status: 403 });
  }
  if (!request.body) return Response.json({ error: "not-a-download" }, { status: 400 });

  const archive = path.join(path.dirname(UPLOAD_DIR), `.upload-${randomBytes(6).toString("hex")}.tar`);
  try {
    let left = largestImport();
    const cap = new Transform({
      transform(chunk: Buffer, _enc, done) {
        left -= chunk.length;
        done(left < 0 ? new TooLarge() : null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(request.body as import("node:stream/web").ReadableStream), cap, createWriteStream(archive));
    } catch (error) {
      if (error instanceof TooLarge) return Response.json({ error: "too-large" }, { status: 413 });
      throw error;
    }
    // a second setup may have finished while the file was arriving
    if (!needsSetup()) return Response.json({ error: "taken" }, { status: 409 });
    const result = await importArchive(archive);
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    recordOrigin(originFromHeaders(request.headers));
    // a download from a site whose password was set on the server carries no
    // password, so its owner still picks one on the setup screen
    return Response.json({ ...result, next: needsSetup() ? "/setup?imported=1" : "/login?imported=1" });
  } finally {
    await rm(archive, { force: true });
  }
}
