import { authedRequest } from "@/lib/auth";
import { publishPost, deliverPost } from "@/lib/publish";
import { getPost, type NewMediaRef } from "@/lib/posts";
import { parseVisibility } from "@/lib/privacy";
import { serializePost } from "@/lib/app-json";

export const runtime = "nodejs";

/**
 * POST /api/app/posts — publish from the native app's composer. v1 takes
 * notes and photo posts (the phone use case); the web composer keeps the
 * rest. Publish → federate goes through the same publishPost + deliverPost
 * path as the web's createPostAction, so failure states land here identically.
 */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    kind?: unknown;
    body?: unknown;
    visibility?: unknown;
    media?: unknown;
  } | null;
  if (!body) return Response.json({ error: "expected a JSON body" }, { status: 400 });

  const kind = body.kind === "photo" ? "photo" : "note";
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 5000) : "";
  // unset means her default (Settings), which is followers only until she changes it
  const visibility = parseVisibility(body.visibility);

  // media refs: the ids the composer staged via POST /api/media, plus alt
  // text and optional pixel size — same shape the web form sends
  const media: NewMediaRef[] = Array.isArray(body.media)
    ? body.media
        .filter((m: unknown): m is { id: string } => typeof (m as { id?: unknown })?.id === "string")
        .map((m: { id: string; alt_text?: unknown; width?: unknown; height?: unknown }) => ({
          id: m.id,
          alt_text: typeof m.alt_text === "string" ? m.alt_text : undefined,
          width: typeof m.width === "number" && Number.isInteger(m.width) && m.width > 0 && m.width < 20000 ? m.width : undefined,
          height: typeof m.height === "number" && Number.isInteger(m.height) && m.height > 0 && m.height < 20000 ? m.height : undefined,
        }))
    : [];

  if (text.length === 0 && media.length === 0) {
    return Response.json({ error: "empty post" }, { status: 400 });
  }

  const { id } = await publishPost({ kind, body: text, media, visibility });
  const delivered = await deliverPost(id);
  const post = getPost(id);
  return Response.json({ post: post ? serializePost(post) : null, delivered }, { status: 201 });
}
