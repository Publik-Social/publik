import { appGate, NO_STORE } from "@/lib/app-request";
import { ownEpisode } from "@/lib/episode-view";
import { getShow, listEpisodes } from "@/lib/podcast";

export const runtime = "nodejs";

/** GET /api/app/podcast — the Podcast section of her page: the show and its episodes, each with the page it plays on. */
export async function GET(request: Request) {
  const denied = await appGate(request);
  if (denied) return denied;
  const show = getShow();
  return Response.json(
    {
      show: show && { title: show.title, about: show.about, cover: `/api/media/${show.coverId}` },
      episodes: show
        ? listEpisodes({ publicOnly: false }).map((post) => {
            const e = ownEpisode(post)!;
            return { id: post.id, number: e.number, title: e.title, href: e.href, at: post.published_at, seconds: e.seconds, followersOnly: post.visibility === "private" };
          })
        : [],
    },
    NO_STORE,
  );
}
