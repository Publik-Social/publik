import Link from "next/link";
import { ListenButton } from "@/components/listen-button";
import { OwnerLine } from "@/components/owner-line";
import { PodcastAppButton } from "@/components/podcast-app-button";
import { RichText } from "@/components/rich-text";
import { buttonVariants } from "@/components/ui/button";
import { ownEpisode } from "@/lib/episode-view";
import { feedUrl, getShow, listEpisodes } from "@/lib/podcast";
import { formatLength } from "@/lib/time-code";

const NEWEST = 5;

/** The Podcast tab on her page: the show, and its newest episodes. All of them are at /podcast. */
export function ProfilePodcast({ owner = false }: { owner?: boolean }) {
  const show = getShow();
  if (!show) return null;
  const episodes = listEpisodes({ publicOnly: !owner });
  const latest = episodes[0] && ownEpisode(episodes[0]);
  const thisYear = new Date().getUTCFullYear();
  return (
    <section aria-label={show.title} className="@container pt-3">
      {owner && <OwnerLine href="/manage/podcast" />}
      <header className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-x-5 gap-y-5 @lg:grid-cols-[168px_minmax(0,1fr)] @lg:gap-x-7">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/media/${show.coverId}`} alt="" className="aspect-square w-full rounded-(--r-media) object-cover ring-1 ring-border @lg:row-span-2 @lg:self-start" />
        <h2 className="font-serif text-[30px] leading-[1.05] tracking-[-0.02em] text-balance @lg:self-end @lg:text-[38px]">{show.title}</h2>
        <div className="@max-lg:col-span-2 @lg:self-start">
          <p className="max-w-[56ch] font-serif text-[18px] leading-[1.45] whitespace-pre-line text-ink-2">
            <RichText text={show.about} internal={owner} />
          </p>
          {latest && (
            <div className="mt-4 flex flex-wrap gap-2">
              <ListenButton track={latest.track} label="Listen to the latest" />
              {episodes.some((e) => e.visibility === "public") && <PodcastAppButton feed={feedUrl()} show={show.title} size="default" />}
            </div>
          )}
        </div>
      </header>

      {episodes.length === 0 ? (
        <div className="mt-7 border-t py-7">
          <p className="max-w-[46ch] text-[15px] text-ink-2">Your first episode goes here. Only you can see this section until then.</p>
          <Link href="/compose" className={buttonVariants({ className: "mt-4" })}>
            New episode
          </Link>
        </div>
      ) : (
        <>
          <ol className="mt-7 border-t">
            {episodes.slice(0, NEWEST).map((post) => {
              const e = ownEpisode(post)!;
              const at = new Date(post.published_at!);
              return (
                <li key={post.id} className="flex items-center gap-3 border-b py-4 @lg:gap-5">
                  <span className="w-8 shrink-0 self-start pt-0.5 font-serif text-[21px] leading-none text-muted-foreground tabular-nums">{e.number}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={e.href} className="font-serif text-[21px] leading-[1.15] tracking-[-0.015em] hover:underline hover:decoration-1 hover:underline-offset-4">
                      {e.title}
                    </Link>
                    <p className="mt-1 text-[13.5px] text-muted-foreground">
                      {[
                        at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: at.getUTCFullYear() === thisYear ? undefined : "numeric", timeZone: "UTC" }),
                        e.seconds ? formatLength(e.seconds) : null,
                        post.visibility === "private" ? "Followers only" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <ListenButton track={e.track} variant="secondary" compact />
                </li>
              );
            })}
          </ol>
          <Link href="/podcast" className="mt-5 inline-block text-[14.5px] font-medium text-highlight hover:underline">
            {episodes.length > NEWEST ? `All ${episodes.length} episodes` : "Go to the podcast"}
          </Link>
        </>
      )}
    </section>
  );
}
