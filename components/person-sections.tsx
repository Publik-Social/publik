import { ExternalLink } from "lucide-react";
import { GroupCover, repliedByNames } from "@/app/groups/ui";
import { PodcastSection } from "@/components/podcast-section";
import { ProfileFollowButton } from "@/components/profile-follow-button";
import { buttonVariants } from "@/components/ui/button";
import { remoteEpisode } from "@/lib/episode-remote";
import type { GroupCard, PodcastCard } from "@/lib/page-card";
import { relative } from "@/lib/relative";
import type { FollowingItem } from "@/lib/social";

const NEWEST = 5;

/** The Podcast tab on another Publik's page, set like her own. The episodes are the ones their server handed over. */
export function PersonPodcast({ show, rows }: { show: PodcastCard; rows: FollowingItem[] }) {
  const episodes = rows.filter((r) => r.episode && r.object_uri && r.activity_type === "Create").sort((a, b) => b.episode!.number - a.episode!.number);
  return (
    <section aria-label={show.title} className="@container pt-3">
      <PodcastSection
        title={show.title}
        about={show.about}
        cover={show.cover}
        feed={show.feed}
        internal
        episodes={episodes.slice(0, NEWEST).map((r) => {
          const e = remoteEpisode(r.object_uri!, r.episode!);
          return { id: r.object_uri!, number: e.number, title: e.title, href: e.href, at: r.occurred_at, seconds: e.seconds, followersOnly: r.boostable === false, track: e.track };
        })}
        more={{ href: show.url, label: show.episodes > NEWEST ? `All ${show.episodes} episodes` : "Go to the podcast", external: true }}
      />
    </section>
  );
}

/** The Groups tab on another Publik's page: she can join from here; the conversations are on their site. */
export function PersonGroups({ groups, host, joined, now }: { groups: GroupCard[]; host: string; joined: Map<string, "accepted" | "pending">; now: number }) {
  return (
    <div className="flex flex-col gap-14 pt-3">
      {groups.map((g) => (
        <section key={g.uri} aria-label={g.name}>
          <GroupCover name={g.name} cover={g.cover} />
          <p className="mt-5 font-mono text-[11px] tracking-[0.08em] text-highlight uppercase">Group · Run by {host}</p>
          <h2 className="mt-2 font-serif text-[34px] leading-none tracking-[-0.02em]">{g.name}</h2>
          {g.summary && <p className="mt-3 max-w-[56ch] font-serif text-[18px] leading-[1.45] whitespace-pre-line text-ink-2">{g.summary}</p>}
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <ProfileFollowButton actorUri={g.uri} initial={joined.get(g.uri) ?? "none"} locked={false} group />
            <a href={g.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "secondary" })}>
              Open the group <ExternalLink className="size-3.5" />
            </a>
          </div>
          {g.latest.length > 0 && (
            <>
              <h3 className="mt-9 border-b pb-2.5 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">Latest</h3>
              <ol className="divide-y">
                {g.latest.map((t) => (
                  <li key={t.id} className="py-5">
                    <p className="font-mono text-[10.5px] tracking-[0.08em] text-highlight uppercase">From {t.from}</p>
                    <a href={`${g.url}#${encodeURIComponent(t.id)}`} target="_blank" rel="noopener noreferrer" className="mt-1.5 block">
                      {t.title && <span className="block font-serif text-[21px] leading-[1.2] tracking-[-0.01em]">{t.title}</span>}
                      {t.text && <span className="line-clamp-4 max-w-[60ch] font-serif text-[18px] leading-[1.45] break-words">{t.text}</span>}
                      {!t.title && !t.text && <span className="font-serif text-[18px] italic">A picture</span>}
                    </a>
                    <p className="mt-1.5 text-[13.5px] text-muted-foreground">
                      {[relative(t.at, now), t.replied.length > 0 ? repliedByNames(t.replied) : null].filter(Boolean).join(" · ")}
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      ))}
    </div>
  );
}
