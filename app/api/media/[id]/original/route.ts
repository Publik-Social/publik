import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { authedRequest } from "@/lib/auth";
import { dropOriginal, findOriginal, ORIGINAL_MAX_BYTES, saveOriginal } from "@/lib/photo-original";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/** GET /api/media/[id]/original: her full-size photo as a download. Only for her. */
export async function GET(request: Request, { params }: Params) {
  const found = (await authedRequest(request)) ? findOriginal((await params).id) : null;
  const info = found && (await stat(found.file).catch(() => null));
  if (!found || !info) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(createReadStream(found.file)) as unknown as ReadableStream, {
    headers: {
      "Content-Type": found.mime,
      "Content-Length": String(info.size),
      "Content-Disposition": `attachment; filename="photo-${found.name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** POST /api/media/[id]/original: the file itself as the body, JPEG or PNG, for a photo that isn't posted yet. */
export async function POST(request: Request, { params }: Params) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const tooBig = () =>
    Response.json({ error: `Full-size photos can be up to ${ORIGINAL_MAX_BYTES / 1024 / 1024} MB.` }, { status: 413 });
  if (Number(request.headers.get("content-length")) > ORIGINAL_MAX_BYTES) return tooBig();
  const data = Buffer.from(await request.arrayBuffer());
  if (data.length > ORIGINAL_MAX_BYTES) return tooBig();
  const result = await saveOriginal((await params).id, data);
  if ("error" in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result, { status: 201 });
}

/** DELETE /api/media/[id]/original: back to standard quality, before posting. */
export async function DELETE(request: Request, { params }: Params) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  return Response.json({ ok: dropOriginal((await params).id) });
}
