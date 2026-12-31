import { appError, appGate, NO_STORE } from "@/lib/app-request";
import { appPerson } from "@/lib/app-feed";
import { serializePost } from "@/lib/app-json";
import { articleBlocks } from "@/lib/article-blocks";
import { repliesTo } from "@/lib/article-page";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { withFootnotes, withRaisedNumbers } from "@/lib/footnotes";
import { picksHtml } from "@/lib/picks";
import { deletePostRows, getPost } from "@/lib/posts";
import { sendDelete } from "@/lib/deliver";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/** GET /api/app/posts/{id} — one of her posts, an essay's text as blocks, and the replies that reached her. */
export async function GET(request: Request, { params }: Params) {
  const denied = await appGate(request);
  if (denied) return denied;
  const post = getPost((await params).id);
  if (!post) return appError("That post is gone.", 404);
  const row = post.full_article
    ? (db.prepare("SELECT content_html, rest_html FROM posts WHERE id = ?").get(post.id) as { content_html: string | null; rest_html: string | null } | undefined)
    : undefined;
  return Response.json(
    {
      post: serializePost(post),
      blocks: row?.content_html != null ? articleBlocks(withRaisedNumbers(withFootnotes(row.content_html + (row.rest_html ?? "") + picksHtml(post.id), { page: `${config.origin.replace(/\/$/, "")}/a/${post.slug}` }))) : [],
      replies: repliesTo(post.id, { publicOnly: false }).map((r) => ({
        uri: r.uri,
        // a reply without an address of its own can't be answered
        person: appPerson(r.uri, r.name, r.handle, r.avatar),
        text: r.text,
        warning: r.warning,
        at: r.at,
      })),
    },
    NO_STORE,
  );
}

/** DELETE /api/app/posts/{id} — everywhere it lives, as the web's Delete does. */
export async function DELETE(request: Request, { params }: Params) {
  const denied = await appGate(request);
  if (denied) return denied;
  const post = getPost((await params).id);
  if (!post) return appError("That post is gone.", 404);
  await sendDelete(post);
  deletePostRows(post.id);
  return Response.json({ ok: true });
}
