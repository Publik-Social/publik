import { getPost } from "@/lib/posts";
import { PostOverlay } from "@/components/post-overlay";
import { config } from "@/lib/config";
import { requestClock } from "@/lib/relative";

/**
 * Soft-navigation interception of /posts/[id]: when you click a card in the
 * grid or feed, this opens the post as an overlay while the URL becomes the
 * permalink. Hard loads (refresh, shares, no-JS) render the full page route.
 */
export default async function InterceptedPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = getPost(id);
  if (!post) return null; // hard route handles missing posts
  return (
    <PostOverlay post={post} author={{ name: config.actorName ?? config.handle, handle: config.displayHandle }} now={requestClock()} />
  );
}
