import { startAudio } from "@/lib/audio-upload";
import { authedRequest } from "@/lib/auth";

export const runtime = "nodejs";

/** POST /api/audio {name, size}: start an episode's upload. The file follows in pieces, see [id]. */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const { name, size } = (await request.json().catch(() => ({}))) as { name?: unknown; size?: unknown };
  const result = await startAudio(String(name ?? ""), Number(size));
  return Response.json(result, { status: "error" in result ? result.status : 201 });
}
