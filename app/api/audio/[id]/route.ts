import { appendAudio, audioProgress, dropAudio } from "@/lib/audio-upload";
import { authedRequest } from "@/lib/auth";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const denied = () => Response.json({ error: "log in first" }, { status: 401 });

/** GET ?ext=mp3: how much has arrived, to carry on after a lost connection. */
export async function GET(request: Request, { params }: Context) {
  if (!(await authedRequest(request))) return denied();
  const received = await audioProgress((await params).id, new URL(request.url).searchParams.get("ext") ?? "");
  return received == null ? Response.json({ error: "gone" }, { status: 404 }) : Response.json({ received });
}

/** PUT ?ext=mp3&offset=0&total=36700160: the next piece, as the raw body. */
export async function PUT(request: Request, { params }: Context) {
  if (!(await authedRequest(request))) return denied();
  const q = new URL(request.url).searchParams;
  const result = await appendAudio((await params).id, q.get("ext") ?? "", {
    offset: Number(q.get("offset")),
    total: Number(q.get("total")),
    // an empty piece asks to finish an upload whose last answer got lost
    body: request.body ?? new ReadableStream({ start: (c) => c.close() }),
  });
  return Response.json(result, { status: "error" in result ? result.status : 200 });
}

/** DELETE ?ext=mp3: give up on an unfinished upload. */
export async function DELETE(request: Request, { params }: Context) {
  if (!(await authedRequest(request))) return denied();
  await dropAudio((await params).id, new URL(request.url).searchParams.get("ext") ?? "");
  return Response.json({ ok: true });
}
