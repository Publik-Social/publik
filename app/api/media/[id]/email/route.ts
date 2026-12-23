import { emailCopy } from "@/lib/email/pictures";
import { openMedia } from "@/lib/media-access";
import { serveFile } from "@/lib/serve-file";

export const runtime = "nodejs";

/** GET /api/media/[id]/email: the picture at the size an email shows it, for whoever may see the picture. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const media = await openMedia(request, id);
  if (media instanceof Response) return media;
  const copy = await emailCopy(id, media);
  return serveFile(request, copy.file, { ...copy, cacheControl: media.cacheControl });
}
