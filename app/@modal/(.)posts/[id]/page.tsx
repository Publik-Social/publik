import { episodePath, getPost } from "@/lib/posts";
import { PostOverlay } from "@/components/post-overlay";
import { ownCardOf, ownLinkCard } from "@/lib/link-cards";
import { ownQuote } from "@/lib/quotes";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";

/**
 * Soft-navigation interception of /posts/[id]: when you click a card in the
 * grid or feed, this opens the post as an overlay while the URL becomes the
 * permalink. Hard loads (refresh, shares, no-JS) render the full page route.
 */
export default async function InterceptedPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = getPost(id);
  if (!post) return null; // hard route handles missing posts
  // same gate as the full page: stories, drafts and followers-only posts are hers alone on the web
  if ((post.kind === "story" || post.visibility === "private" || !post.published_at) && !(await isAuthed())) return null;
  // articles are long reads: never in an overlay, always on their own page
  if (post.full_article && post.slug && post.published_at) redirect(`/a/${post.slug}`);
  const episode = episodePath(post);
  if (episode) redirect(episode);
  const profile = getProfile();
  const quote = ownQuote(post.id);
  return (
    <PostOverlay
      post={post}
      card={quote ? ownCardOf(quote.url) : post.kind === "note" && post.media.length === 0 ? ownLinkCard(post.body) : null}
      quote={quote}
      author={{ name: profile.name || config.actorName || config.handle, handle: config.displayHandle, avatar: profile.avatarUrl }}
      now={requestClock()}
    />
  );
}
