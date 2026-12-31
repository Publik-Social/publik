import { appBody, appError, appGate, NO_STORE } from "@/lib/app-request";
import { appOwnStory, appStoryGroup } from "@/lib/app-feed";
import { likedUris } from "@/lib/likes";
import { findMedia } from "@/lib/media";
import { appMediaRefs } from "@/lib/app-json";
import { getPost } from "@/lib/posts";
import { publishPost } from "@/lib/publish";
import { maybeRefreshRemoteStories, remoteStoryGroups } from "@/lib/remote-stories";
import { liveStories } from "@/lib/stories";
import { isMediaLook, MEDIA_LOOKS, parseStoryStyle, TEXT_LOOKS } from "@/lib/story-style";

export const runtime = "nodejs";

/** GET /api/app/stories — her live stories, and those of the Publik people she follows. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  maybeRefreshRemoteStories();
  const loved = new Set(likedUris());
  /** `looks`: what this server takes, so the app offers no other */
  return Response.json({ own: liveStories().map(appOwnStory), people: remoteStoryGroups().map((g) => appStoryGroup(g, loved)), looks: [...TEXT_LOOKS, ...MEDIA_LOOKS].map((l) => l.look) }, NO_STORE);
}

/**
 * POST /api/app/stories — {body, style, media}. A story goes to her followers
 * and is gone after 24 hours, as from the web's editor. A clip's still comes
 * second in `media`. Deleting one is DELETE /api/app/posts/{id}.
 */
export async function POST(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const body = await appBody(request);
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 5000) : "";
  const media = appMediaRefs(body.media);
  const style = parseStoryStyle(body.style);
  if (!text && media.length === 0) return appError("empty story");
  if (!style || isMediaLook(style.look) !== media.length > 0) return appError("that look doesn't fit the story");
  if (media.some((m) => !findMedia(m.id))) return appError("The picture didn\u2019t upload. Try again.", 409);
  const { id } = await publishPost({ kind: "story", body: text, media, storyStyle: style });
  const post = getPost(id);
  return Response.json({ story: post ? appOwnStory(post) : null }, { status: 201 });
}
