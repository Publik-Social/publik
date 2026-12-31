import { authedRequest } from "@/lib/auth";
import { deliver } from "@/lib/deliver";
import { publishPost } from "@/lib/publish";
import { getPost } from "@/lib/posts";
import { parseVisibility } from "@/lib/privacy";
import { firstPostOut, nothingPosted, rememberFirstAudience } from "@/lib/first-post";
import { joinedGroup } from "@/lib/joined-groups";
import { appMediaRefs, serializePost } from "@/lib/app-json";

export const runtime = "nodejs";

/**
 * POST /api/app/posts — publish from the native app's composer. v1 takes
 * notes and photo posts (the phone use case); the web composer keeps the
 * rest. Publish → federate goes through the same publishPost + deliver
 * path as the web's createPostAction, so failure states land here identically.
 */
export async function POST(request: Request) {
  if (!(await authedRequest(request))) return Response.json({ error: "log in first" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    kind?: unknown;
    body?: unknown;
    visibility?: unknown;
    media?: unknown;
    /** a group she joined, by its address */
    group?: unknown;
    /** her answer to "Who can see your first post?" is kept */
    remember?: unknown;
  } | null;
  if (!body) return Response.json({ error: "expected a JSON body" }, { status: 400 });

  const kind = body.kind === "photo" ? "photo" : "note";
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 5000) : "";
  // unset means her default (Settings), which is followers only until she changes it
  const visibility = parseVisibility(body.visibility);

  const media = appMediaRefs(body.media);

  if (text.length === 0 && media.length === 0) {
    return Response.json({ error: "empty post" }, { status: 400 });
  }

  const toGroup = typeof body.group === "string" && body.group ? joinedGroup(body.group) : null;
  if (body.group && !toGroup) return Response.json({ error: "You\u2019re not in that group any more." }, { status: 409 });
  if (body.remember === true) rememberFirstAudience(visibility);
  const first = !toGroup && nothingPosted();
  const { id } = await publishPost({ kind, body: text, media, visibility: toGroup ? "public" : visibility, toGroup });
  const delivered = await deliver(id);
  const post = getPost(id);
  return Response.json({ post: post ? serializePost(post) : null, delivered, first: first ? firstPostOut(id) : null }, { status: 201 });
}
