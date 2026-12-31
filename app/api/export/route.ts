import { Readable } from "node:stream";
import { authedRequest } from "@/lib/auth";
import { exportArchive, exportName } from "@/lib/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/export: the owner's "Download everything" file (lib/export.ts). */
export async function GET(request: Request) {
  if (!(await authedRequest(request))) return new Response("Not found", { status: 404 });
  const stream = Readable.toWeb(Readable.from(exportArchive())) as unknown as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-tar",
      "Content-Disposition": `attachment; filename="${exportName()}.tar"`,
      "Cache-Control": "private, no-store",
    },
  });
}
