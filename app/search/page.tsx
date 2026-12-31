import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, Search } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { FeedPosts } from "@/components/feed-posts";
import { HeaderFollow } from "@/components/header-follow";
import { frame, measure } from "@/components/page-frame";
import { PersonRow } from "@/components/person-row";
import { Button } from "@/components/ui/button";
import { fieldShellClass } from "@/components/ui/input";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { searchFeed } from "@/lib/feed-search";
import { isHashtag, tagHref } from "@/lib/hashtags";
import { clientIp } from "@/lib/login-limit";
import { normalizeTarget, profileHref } from "@/lib/people-href";
import { getProfile } from "@/lib/profile";
import { postTime, requestClock } from "@/lib/relative";
import { searchOwn, searchPeople, type Found } from "@/lib/search";
import { QUERY_MAX, searchWords, type Part } from "@/lib/search-words";
import { unreadCount } from "@/lib/social";
import { maySearch } from "@/lib/visitor-limit";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

const FEED_SHOWN = 40;

/**
 * Search. For her: her own posts and essays, drafts and
 * archive included, what reached her feed, and people. For visitors: her
 * public posts. A plain form, so it works before any script has loaded.
 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, QUERY_MAX);
  if (isHashtag(query)) redirect(tagHref(query));
  const authed = await isAuthed();
  const now = requestClock();
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const words = searchWords(query);
  const wait = !authed && words.length > 0 && !maySearch(clientIp(await headers()));

  const own = wait ? { found: [], more: false } : searchOwn(words, { visitor: !authed });
  const people = authed && words.length > 0 ? searchPeople(words) : [];
  const feed = authed && words.length > 0 ? searchFeed(query) : [];
  const nothing = own.found.length + people.length + feed.length === 0;
  // a whole address: someone who may be nowhere here yet
  const address = authed && query.includes("@") ? normalizeTarget(query) : null;

  return (
    <main className="min-h-screen pb-24">
      {authed ? (
        <AppHeader handle={config.displayHandle} me={profile} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "Search" }} />
      ) : (
        <AppHeader handle={config.displayHandle} me={profile} back="/" folio={{ section: "Search" }} action={<HeaderFollow first={first} />} />
      )}
      <div className={`${frame} pt-6 sm:pt-9`}>
        <div className={measure}>
          <h1 className="sr-only">Search</h1>
          <form action="/search" role="search" className={`flex h-[50px] items-center gap-2.5 pr-1.5 pl-3.5 ${fieldShellClass}`}>
            <Search aria-hidden className="size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.6} />
            <input
              key={query}
              type="search"
              name="q"
              defaultValue={query}
              autoFocus={!query}
              maxLength={QUERY_MAX}
              required
              autoComplete="off"
              enterKeyHint="search"
              aria-label={authed ? "Search posts, essays and people" : `Search ${first}’s posts`}
              placeholder={authed ? "A word, a name or a #hashtag" : `Search ${first}’s posts`}
              className="h-full min-w-0 flex-1 bg-transparent text-[16px] leading-[22px] outline-none placeholder:text-muted-foreground"
            />
            <Button type="submit" size="sm">
              Search
            </Button>
          </form>

          {words.length === 0 ? (
            <p className="mt-4 px-1 text-[14px] text-muted-foreground">
              {authed ? "Finds your own posts and essays, posts from people, groups and blogs you follow, and people. Direct messages aren’t included." : `Finds what ${first} has posted for everyone.`}
            </p>
          ) : wait ? (
            <p role="status" className="mt-12 text-center text-[14.5px] text-muted-foreground">
              That&rsquo;s a lot of searches. Try again in a while.
            </p>
          ) : (
            nothing && (
              <p role="status" className="mt-12 text-center text-[14.5px] text-muted-foreground">
                Nothing found for &ldquo;{query}&rdquo;.{words.length > 1 && " Try fewer words."}
              </p>
            )
          )}
          {address && people.length === 0 && (
            <p className="mt-4 text-center text-[14.5px]">
              <Link href={profileHref(address, address)!} prefetch={false} className="font-medium text-highlight hover:underline">
                Look up {address}
              </Link>
            </p>
          )}

          <div className="mt-9 flex flex-col gap-11">
            {people.length > 0 && (
              <Group id="people" title="People">
                <ul className="mt-1 divide-y">
                  {people.map((p) => (
                    <PersonRow key={p.uri} uri={p.uri} handle={p.handle} name={p.name} avatar={p.avatar} linkOut={p.link != null} action={<span className="shrink-0 text-[13.5px] text-muted-foreground">{p.note}</span>} />
                  ))}
                </ul>
              </Group>
            )}
            {own.found.length > 0 && (
              <Group id="own" title={authed ? "Yours" : `${own.found.length}${own.more ? "+" : ""} ${own.found.length === 1 ? "post" : "posts"}`}>
                <ul className="mt-1 divide-y">
                  {own.found.map((f) => (
                    <OwnRow key={f.post.id} found={f} now={now} />
                  ))}
                </ul>
                {own.more && <More />}
              </Group>
            )}
            {feed.length > 0 && (
              <Group id="feed" title="From your feed">
                <FeedPosts items={feed.slice(0, FEED_SHOWN)} now={now} label={`Posts with ${query}`} />
                {feed.length > FEED_SHOWN && <More />}
              </Group>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function Group({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`found-${id}`}>
      <h2 id={`found-${id}`} className="font-serif text-[23px] leading-none tracking-[-0.02em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

const More = () => <p className="pt-4 text-[13.5px] text-muted-foreground">These are the newest. Add a word to find older ones.</p>;

function Marked({ parts }: { parts: Part[] }) {
  return parts.map((p, i) =>
    p.hit ? (
      <mark key={i} className="rounded-[3px] bg-highlight/15 text-foreground">
        {p.text}
      </mark>
    ) : (
      p.text
    ),
  );
}

const KIND: Record<string, string> = { note: "Note", photo: "Photo", video: "Video", article: "Link", episode: "Episode" };

/** One of her posts, short: the words where they stand in it, and its picture small. */
function OwnRow({ found: { post, href, at, state, title, text }, now }: { found: Found; now: number }) {
  const picture = post.cover ?? post.media.find((m) => m.media_type === "image");
  return (
    <li>
      <Link href={href} prefetch={false} className="group flex gap-4 py-4">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
            <span className="text-highlight">{post.full_article || (state === "draft" && post.kind === "article") ? "Essay" : post.in_reply_to ? "Reply" : (KIND[post.kind] ?? "Post")}</span>
            <span className="tabular-nums">{postTime(at, now)}</span>
            {state === "draft" ? (
              <span>Draft</span>
            ) : state === "archived" ? (
              <span>Archived</span>
            ) : post.to_group_handle ? (
              <span>In {post.to_group_handle.split("@").filter(Boolean)[0]}</span>
            ) : (
              post.visibility === "private" && <Lock className="size-3" strokeWidth={2} aria-label="Followers" />
            )}
          </span>
          {title && (
            <span className="mt-1.5 block font-serif text-[20px] leading-[1.15] tracking-[-0.015em] break-words group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
              <Marked parts={title} />
            </span>
          )}
          {text.length > 0 && (
            <span className={`mt-1 line-clamp-3 font-serif text-[16px] leading-[1.45] break-words ${title ? "text-ink-2" : "text-foreground"}`}>
              <Marked parts={text} />
            </span>
          )}
        </span>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture.path} alt="" loading="lazy" className="size-[72px] shrink-0 rounded-xl bg-muted object-cover" />
        )}
      </Link>
    </li>
  );
}
