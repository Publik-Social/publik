import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Lock, PenLine } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { Brand, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { ThemeToggle } from "@/components/theme-toggle";
import { LikeMark, ReplyMark, RepostMark } from "@/components/icons";
import { ReadingProgress } from "@/components/reading-progress";
import { ShareButton } from "@/components/share-button";
import { moreFrom, repliesTo, withOpening, withPullCredits } from "@/lib/article-page";
import { reactionsFor } from "@/lib/reactions";
import { relative, requestClock } from "@/lib/relative";
import { getArticleBySlug, readingMinutes, sanitizeArticleHtml, textFromHtml, type ArticleRow } from "@/lib/articles";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { isPrivate } from "@/lib/privacy";
import { getProfile } from "@/lib/profile";

/**
 * The reading page for an article: /a/{slug}. This is the article's `url`
 * in the fediverse, the link people share, and what link previews read
 * (Open Graph). Same gate as /posts/[id]: followers-only articles, and
 * everything while her profile is private, are for her alone on the web.
 */

type Props = { params: Promise<{ slug: string }> };

async function readable(slug: string): Promise<ArticleRow | null> {
  const article = getArticleBySlug(decodeURIComponent(slug));
  if (!article) return null;
  if ((article.visibility === "private" || isPrivate()) && !(await isAuthed())) return null;
  return article;
}

const origin = () => config.origin.replace(/\/$/, "");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await readable(slug);
  // nothing about a hidden article goes into the page head
  if (!article) return {};
  const profile = getProfile();
  const description = article.subtitle ?? textFromHtml(article.content_html).slice(0, 200);
  const url = `${origin()}/a/${article.slug}`;
  const cover = article.cover_media_id ? `${origin()}/api/media/${article.cover_media_id}` : null;
  return {
    title: article.title,
    description,
    authors: [{ name: profile.name, url: `${origin()}/` }],
    alternates: {
      canonical: url,
      // fediverse apps that are handed this link find the Article here
      types: {
        "application/activity+json": `${origin()}/posts/${article.id}`,
        "application/rss+xml": `${origin()}/feed.xml`,
      },
    },
    openGraph: {
      type: "article",
      url,
      title: article.title,
      description,
      siteName: profile.name,
      publishedTime: article.published_at ?? undefined,
      modifiedTime: article.edited_at ?? undefined,
      authors: [profile.name],
      ...(cover && { images: [{ url: cover }] }),
    },
    twitter: { card: cover ? "summary_large_image" : "summary" },
    other: { "fediverse:creator": config.displayHandle.replace(/^@/, "") },
  };
}

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const found = getArticleBySlug(decodeURIComponent(slug));
  if (!found) notFound();
  const article = await readable(slug);
  // a hidden article sends visitors to the "This profile is private" page
  if (!article) redirect("/");
  const authed = await isAuthed();
  const profile = getProfile();
  const minutes = readingMinutes(article.content_html);
  const counts = reactionsFor(article.id);
  const replies = repliesTo(article.id, { publicOnly: !authed });
  const next = moreFrom(article);
  const now = requestClock();

  const domain = domainOf(config.displayHandle);
  const first = profile.name.split(/\s+/)[0];
  const url = `${origin()}/a/${article.slug}`;
  // stored sanitized; cleaned again here so the page never trusts the database alone
  const body = withPullCredits(withOpening(sanitizeArticleHtml(article.content_html)), article.title);
  // visitors react from their own app (the follow box); she sees who did in Activity
  const reactHref = authed ? "/activity" : "#follow";
  const reacts = [
    { label: "Like", n: counts.likes, Icon: LikeMark },
    { label: "Repost", n: counts.boosts, Icon: RepostMark },
    { label: "Reply", n: Math.max(counts.replies, replies.length), Icon: ReplyMark },
  ];

  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <header className="app-blur-header relative border-b">
        <div className="flex h-[54px] items-center gap-1.5 px-3 sm:h-[60px] sm:gap-4 sm:px-7">
          <Link
            href="/"
            aria-label="Back"
            className="-ml-1 flex size-[38px] shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground sm:-ml-2"
          >
            <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
          </Link>
          <span className="min-w-0 flex-1">
            <Brand name={profile.name} domain={domain} />
          </span>
          <ThemeToggle className="max-sm:hidden" />
          {authed ? (
            <Link
              href={`/write/${article.id}`}
              className="flex h-[34px] items-center gap-1.5 rounded-lg border border-foreground px-3 text-[13.5px] font-medium transition-colors hover:bg-muted sm:h-[38px] sm:px-3.5 sm:text-sm"
            >
              <PenLine className="size-4" strokeWidth={1.5} /> Edit
            </Link>
          ) : (
            <a
              href="#follow"
              className="flex h-[34px] items-center rounded-lg bg-primary px-3 text-[13.5px] font-medium whitespace-nowrap text-primary-foreground transition hover:bg-primary/90 sm:h-[38px] sm:px-4 sm:text-sm"
            >
              Follow {first}
            </a>
          )}
        </div>
        <ReadingProgress target="essay" />
      </header>

      <main>
        <article id="essay">
          <header className="mx-auto max-w-[1120px] px-[18px] pt-7 sm:px-7 sm:pt-[60px]">
            <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10.5px] font-medium tracking-[0.16em] uppercase">
              <span className="text-highlight">Essay · {minutes} min</span>
              {article.visibility === "private" && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Lock className="size-3" strokeWidth={2} /> Followers only
                </span>
              )}
            </p>
            <h1 className="mt-3.5 max-w-[920px] font-serif text-[48px] leading-[0.97] tracking-[-0.022em] text-balance sm:mt-[18px] sm:text-[72px] sm:leading-[0.95] lg:text-[92px] lg:leading-[0.94]">
              {article.title}
            </h1>
            {article.subtitle && (
              <p className="mt-3.5 max-w-[760px] font-serif text-[20px] leading-[1.35] text-pretty text-ink-2 italic sm:mt-5 sm:text-[25px]">
                {article.subtitle}
              </p>
            )}
            <div className="mt-[22px] flex items-center gap-3.5 border-t border-b border-t-foreground py-4 sm:mt-8">
              <span className="story-ring shrink-0">
                <span className="block rounded-[var(--av-ring-r)] bg-background p-[2px]">
                  <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={40} />
                </span>
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <Link href="/" className="block truncate text-[14px] font-semibold hover:underline">
                  {profile.name}
                </Link>
                <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground tabular-nums">
                  <span>{domain}</span>
                  {article.published_at && (
                    <>
                      <span aria-hidden>·</span>
                      <time dateTime={article.published_at}>{longDate(article.published_at)}</time>
                    </>
                  )}
                  {article.edited_at && (
                    <>
                      <span aria-hidden>·</span>
                      <span title={`Edited ${longDate(article.edited_at)}`}>edited</span>
                    </>
                  )}
                </span>
              </span>
              <ShareButton url={url} title={article.title} className="max-sm:hidden" />
            </div>
          </header>

          {article.cover_media_id && (
            <figure className="mx-auto mt-6 max-w-[1120px] sm:mt-10 sm:px-7">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/media/${article.cover_media_id}`}
                alt=""
                className="aspect-[4/3] w-full bg-muted object-cover sm:aspect-[21/9] sm:rounded-(--r-media)"
              />
            </figure>
          )}

          <div className="mx-auto max-w-[660px] px-[18px] pt-[30px] sm:px-0 sm:pt-12">
            <div className="article-body reading" dangerouslySetInnerHTML={{ __html: body }} />
          </div>
        </article>

        <footer className="mx-auto mt-12 max-w-[660px] px-[18px] sm:mt-14 sm:px-0">
          <div className="flex items-center gap-1.5 border-t border-b border-t-foreground py-3.5 sm:gap-2.5">
            {reacts.map(({ label, n, Icon }) => (
              <a
                key={label}
                href={reactHref}
                className="flex h-[38px] items-center gap-2 rounded-lg border bg-card px-2.5 text-[13.5px] text-ink-2 tabular-nums transition-colors hover:border-foreground hover:text-foreground sm:px-3.5"
              >
                <Icon className="size-[18px]" />
                {n > 0 ? `${label} · ${n}` : label}
              </a>
            ))}
            <ShareButton url={url} title={article.title} className="ml-auto max-sm:hidden" />
          </div>

          <div className="border-b pt-[30px] pb-7">
            <p className="font-serif text-[34px] leading-none tracking-[-0.022em] sm:text-[40px]">That&rsquo;s the piece.</p>
            <p className="mt-2 font-serif text-[18px] leading-[1.45] text-ink-2">
              {authed ? "Your readers can reply from wherever they follow you." : "Reply if it moved you, or moved you to disagree."}
            </p>
            {next && (
              <p className="mt-[18px] flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span className="text-[10.5px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
                  More from {first} · {shortDate(next.published_at)}
                </span>
                <Link href={`/a/${next.slug}`} className="font-serif text-[19px] leading-snug hover:underline hover:decoration-1 hover:underline-offset-4">
                  {next.title}
                </Link>
              </p>
            )}
          </div>

          {!authed && <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domain} />}

          {replies.length > 0 && (
            <section aria-label="Replies" className="mt-11">
              <div className="flex items-baseline justify-between border-b border-foreground pb-3">
                <h2 className="font-serif text-[28px] leading-none tracking-[-0.02em]">
                  {replies.length === 1 ? "1 reply" : `${replies.length} replies`}
                </h2>
                <span className="text-[13px] text-muted-foreground">Oldest first</span>
              </div>
              <ol>
                {replies.map((r) => (
                  <li key={r.uri} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 border-b py-[18px]">
                    <ActorAvatar src={r.avatar} name={r.name} handle={r.handle ?? r.name} size={32} />
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px]">
                        <b className="font-semibold">{r.name}</b>
                        <span className="text-muted-foreground">
                          {r.handle && <> · {domainOf(r.handle)}</>} ·{" "}
                          <a href={r.uri} rel="nofollow noopener noreferrer" className="hover:underline">
                            {relative(r.at, now)}
                          </a>
                        </span>
                      </p>
                      <p className="mt-[3px] text-[15px] leading-[1.5] break-words whitespace-pre-line text-pretty">{r.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

        </footer>
      </main>
    </div>
  );
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}
