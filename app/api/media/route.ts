import { uploadMedia } from "@/lib/media";
import { authedRequest } from "@/lib/auth";

export const runtime = "nodejs";

/** POST /api/media — binary upload (multipart, field "file"). Images ≤ 20 MB, videos ≤ 50 MB. */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "multipart field 'file' required" }, { status: 400 });
  }
  const result = await uploadMedia(file);
  if ("error" in result) return Response.json(result, { status: result.status });
  return Response.json(result, { status: 201 });
}
