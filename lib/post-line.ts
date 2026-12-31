import type { PostLine } from "@/components/post-list";
import type { Post } from "@/lib/posts";
import { reactionsFor } from "@/lib/reactions";

/** A post as a row in Manage > Posts and Manage > Archive. */
export function postLine(p: Post): PostLine {
  return {
    id: p.id,
    href: `/posts/${p.id}`,
    who: p.published_at ? p.visibility : "me",
    reactions: reactionsFor(p.id),
    words: (p.title ?? p.body).replace(/\s+/g, " ").slice(0, 160),
    when: new Date(p.published_at ?? p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    picture: (p.cover ?? p.media.find((m) => m.media_type === "image"))?.path ?? null,
    clip: p.media.find((m) => m.media_type === "video")?.path ?? null,
    pictures: p.kind === "article" ? 0 : p.media.length,
  };
}
