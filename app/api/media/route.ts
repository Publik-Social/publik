import { uploadImage } from "@/lib/media";

export const runtime = "nodejs";

/** POST /api/media — binary image upload (multipart, field "file"). */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "multipart field 'file' required" }, { status: 400 });
  }
  const result = await uploadImage(file);
  if ("error" in result) return Response.json(result, { status: result.status });
  return Response.json(result, { status: 201 });
}
