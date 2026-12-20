import type { MediaRow, Post } from "@/lib/posts";
import type { StoryItem } from "@/components/story-viewer";

/**
 * The sample people on publik.social, drawn with the app's own
 * components. Photos from Unsplash (credited in the footer), in public/site.
 */
export const lea = { name: "Lea Marin", handle: "@lea@lea.publik.social", domain: "lea.publik.social", avatar: "/site/avatar-lea.jpg" };
export const juni = { name: "Juni", handle: "@juni@mastodon.social", avatar: "/site/avatar-juni.jpg" };

const hour = 3_600_000;

function media(id: string, path: string, alt: string, width: number, height: number): MediaRow {
  return { id, position: 0, media_type: "image", mime: "image/jpeg", path, alt_text: alt, width, height };
}

function post(p: Partial<Post> & Pick<Post, "id" | "kind">, now: number): Post {
  const at = new Date(now - 3 * hour).toISOString();
  return {
    title: null, body: "", url: null, published_at: at, expires_at: null, created_at: at, delivery_state: "sent",
    edited_at: null, in_reply_to: null, reply_to_actor: null, reply_to_handle: null, visibility: "public",
    full_article: false, slug: null, subtitle: null, cover: null, reading_minutes: 0, media: [], story_style: null,
    ...p,
  };
}

export const photoPost = (now: number) =>
  post({
    id: "sample-drawings", kind: "photo", body: "Hands, from Tuesday’s drawing class.",
    media: [media("sample-drawings-1", "/site/post.jpg", "Pencil sketches of hands on paper", 960, 1200)],
  }, now);

export const essay = (now: number) =>
  post({
    id: "sample-essay", kind: "article", full_article: true, slug: "twenty-minutes", reading_minutes: 6,
    title: "Twenty minutes with one painting",
    subtitle: "I went to see the whole room and ended up staying in front of a single canvas.",
    cover: media("sample-cover", "/site/cover.jpg", "A woman looking at a large red painting in a museum", 1260, 540),
    published_at: new Date(now - 26 * hour).toISOString(),
  }, now);

export const reply = (now: number) => ({
  uri: "https://mastodon.social/@juni/sample", name: juni.name, handle: juni.handle, avatar: juni.avatar,
  text: "The one top left is my favourite.", at: new Date(now - 2 * hour).toISOString(),
});

export const stories = (now: number): StoryItem[] => [
  {
    id: "sample-story", body: "", published_at: new Date(now - 2 * hour).toISOString(),
    expires_at: new Date(now + 22 * hour).toISOString(),
    media: [{ path: "/site/story.jpg", media_type: "image", alt_text: "A man in a silver suit crossing a street" }],
    style: { v: 1, look: "caption", focal: { x: 0.5, y: 0.5 }, zoom: 1 },
  },
];
