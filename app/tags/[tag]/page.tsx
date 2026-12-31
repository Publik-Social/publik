import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader, domainOf } from "@/components/app-header";
import { ArchiveColumns } from "@/components/archive-columns";
import { ArchiveItem } from "@/components/archive-item";
import { guessHeight } from "@/components/archive";
import { FeedPosts } from "@/components/feed-posts";
import { FollowCta } from "@/components/follow-cta";
import { HeaderFollow } from "@/components/header-follow";
import { PageHead, frame, measure } from "@/components/page-frame";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { taggedInFeed } from "@/lib/feed-search";
import { isLocked } from "@/lib/follow-requests";
import { isHashtag, tagKey } from "@/lib/hashtags";
import { listPostsTagged, type Post } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";
import { unreadCount } from "@/lib/social";

/** "malmö" out of the address, or null when it isn't a hashtag. */
function readTag(param: string): string | null {
  try {
    const tag = decodeURIComponent(param).normalize("NFC");
    return isHashtag(`#${tag}`) ? tag : null;
  } catch {
    return null;
  }
}

/** Never in search engines: it only repeats posts that have pages of their own. */
export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }): Promise<Metadata> {
  const tag = readTag((await params).tag);
  return { title: tag ? `#${tag}` : "Hashtag", robots: { index: false } };
}

/**
 * A hashtag: her own posts with it, and for her also those from the people,
 * groups and blogs she follows, out of what has reached this server. Visitors
 * get her public posts only. Links in posts sent to other servers lead here.
 */
export default async function TagPage({ params }: { params: Promise<{ tag: string }> }) {
  const tag = readTag((await params).tag);
  if (!tag) notFound();
  const key = tagKey(tag);
  const now = requestClock();
  const authed = await isAuthed();
  const profile = getProfile();
  const own = listPostsTagged(key, { visitor: !authed });

  if (!authed) {
    const first = profile.name.split(/\s+/)[0];
    return (
      <main className="min-h-screen pb-24">
        <AppHeader handle={config.displayHandle} me={profile} back="/" folio={{ section: "Hashtag" }} action={<HeaderFollow first={first} />} />
        <div className={`${frame} flex flex-col gap-4 pt-6 sm:pt-9`}>
          <PageHead title={<span className="break-all">#{tag}</span>} aside={count(own.length)} />
          {own.length > 0 ? <Own posts={own} now={now} admin={false} /> : <Nothing>{first} hasn&rsquo;t posted anything for everyone with #{tag}.</Nothing>}
          <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domainOf(config.displayHandle)} approves={isLocked()} byEmail={emailOn()} />
        </div>
      </main>
    );
  }

  const rows = taggedInFeed(key);

  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={profile} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "Hashtag" }} />
      <div className={`${frame} flex flex-col gap-10 pt-6 sm:pt-9`}>
        <PageHead title={<span className="break-all">#{tag}</span>} aside={count(own.length + rows.length)} />
        {own.length + rows.length === 0 && <Nothing>Nothing with #{tag} yet, from you or from anyone you follow.</Nothing>}
        {own.length > 0 && (
          <section aria-labelledby="tag-own">
            <h2 id="tag-own" className="font-serif text-[23px] leading-none tracking-[-0.02em]">
              Yours
            </h2>
            <Own posts={own} now={now} admin />
          </section>
        )}
        {rows.length > 0 && (
          <section aria-labelledby="tag-feed" className={own.length > 0 ? "" : "-mt-6"}>
            <div className={measure}>
              <h2 id="tag-feed" className="font-serif text-[23px] leading-none tracking-[-0.02em]">
                From your feed
              </h2>
              <FeedPosts items={rows} now={now} label={`Posts with #${tag}`} />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

const count = (n: number) => (n === 0 ? undefined : `${n} ${n === 1 ? "post" : "posts"}`);

function Own({ posts, now, admin }: { posts: Post[]; now: number; admin: boolean }) {
  return (
    <ArchiveColumns
      items={posts.map((post) => ({
        key: post.id,
        id: `post-${post.id}`,
        guess: guessHeight({ post, at: post.published_at ?? post.created_at }),
        node: <ArchiveItem post={post} now={now} admin={admin} />,
      }))}
    />
  );
}

function Nothing({ children }: { children: React.ReactNode }) {
  return <p className="px-6 py-14 text-center text-[14.5px] text-muted-foreground">{children}</p>;
}
