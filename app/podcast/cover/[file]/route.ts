import { findMedia } from "@/lib/media";
import { getShow } from "@/lib/podcast";
import { serveFile } from "@/lib/serve-file";

export const runtime = "nodejs";

/** The show's cover under a name that ends in .jpg or .png: some podcast apps refuse a picture without. */
async function serve(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = (await params).file.replace(/\.(jpg|png)$/, "");
  const found = getShow()?.coverId === id ? findMedia(id) : null;
  if (!found) return new Response("Not found", { status: 404 });
  return serveFile(request, found.file, { mime: found.row.mime, cacheControl: "public, max-age=31536000, immutable" });
}

export const GET = serve;
export const HEAD = serve;
