import Link from "next/link";
import { OwnerLine } from "@/components/owner-line";
import { PodcastSection } from "@/components/podcast-section";
import { buttonVariants } from "@/components/ui/button";
import { ownEpisode } from "@/lib/episode-view";
import { feedUrl, getShow, listEpisodes } from "@/lib/podcast";

const NEWEST = 5;

/** The Podcast tab on her page: the show, and its newest episodes. All of them are at /podcast. */
export function ProfilePodcast({ owner = false }: { owner?: boolean }) {
  const show = getShow();
  if (!show) return null;
  const episodes = listEpisodes({ publicOnly: !owner });
  return (
    <section aria-label={show.title} className="@container pt-3">
      {owner && <OwnerLine href="/manage/podcast" />}
      <PodcastSection
        title={show.title}
        about={show.about}
        cover={`/api/media/${show.coverId}`}
        feed={episodes.some((e) => e.visibility === "public") ? feedUrl() : null}
        internal={owner}
        episodes={episodes.slice(0, NEWEST).map((post) => {
          const e = ownEpisode(post)!;
          return { id: post.id, number: e.number, title: e.title, href: e.href, at: post.published_at, seconds: e.seconds, followersOnly: post.visibility === "private", track: e.track };
        })}
        more={{ href: "/podcast", label: episodes.length > NEWEST ? `All ${episodes.length} episodes` : "Go to the podcast" }}
      >
        <div className="mt-7 border-t py-7">
          <p className="max-w-[46ch] text-[15px] text-ink-2">Your first episode goes here. Only you can see this section until then.</p>
          <Link href="/compose" className={buttonVariants({ className: "mt-4" })}>
            New episode
          </Link>
        </div>
      </PodcastSection>
    </section>
  );
}
