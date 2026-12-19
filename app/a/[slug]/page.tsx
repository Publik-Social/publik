import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Lock, PenLine } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { Brand, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { ThemeToggle } from "@/components/theme-toggle";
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

  const domain = domainOf(config.displayHandle);
  const first = profile.name.split(/\s+/)[0];

  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <header className="app-blur-header border-b">
        <div className="mx-auto flex h-[60px] max-w-[1120px] items-center gap-2 px-4 sm:gap-3 sm:px-7">
          <Link
            href="/"
            aria-label="Back"
            className="-ml-2 flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
          </Link>
          <span className="min-w-0 flex-1">
            <Brand name={profile.name} domain={domain} />
          </span>
          <ThemeToggle />
          {authed ? (
            <Link
              href={`/write/${article.id}`}
              className="flex h-[38px] items-center gap-1.5 rounded-lg border border-foreground px-3.5 text-sm font-medium transition-colors hover:bg-muted"
            >
              <PenLine className="size-4" strokeWidth={1.5} /> Edit
            </Link>
          ) : (
            <a
              href="#follow"
              className="flex h-[38px] items-center rounded-lg bg-primary px-4 text-sm font-medium whitespace-nowrap text-primary-foreground transition hover:bg-primary/90"
            >
              Follow {first}
            </a>
          )}
        </div>
      </header>

      <main>
        <article>
          <header className="mx-auto max-w-[1120px] px-5 pt-10 sm:px-7 sm:pt-16">
            <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10.5px] font-medium tracking-[0.16em] uppercase">
              <span className="text-highlight">Essay · {minutes} min</span>
              {article.visibility === "private" && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Lock className="size-3" strokeWidth={2} /> Followers only
                </span>
              )}
            </p>
            <h1 className="mt-4 max-w-[920px] font-serif text-[46px] leading-[0.98] tracking-[-0.022em] text-balance sm:text-[72px] sm:leading-[0.95] lg:text-[92px] lg:leading-[0.94]">
              {article.title}
            </h1>
            {article.subtitle && (
              <p className="mt-5 max-w-[760px] font-serif text-[21px] leading-[1.35] text-pretty text-ink-2 italic sm:text-[25px]">
                {article.subtitle}
              </p>
            )}
            <div className="mt-8 flex items-center gap-3.5 border-t border-b border-t-foreground py-4">
              <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={40} />
              <span className="min-w-0 flex-1 leading-tight">
                <Link href="/" className="block truncate text-[14px] font-semibold hover:underline">
                  {profile.name}
                </Link>
                <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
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
            </div>
          </header>

          {article.cover_media_id && (
            <div className="mx-auto mt-10 max-w-[1120px] px-5 sm:px-7">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/media/${article.cover_media_id}`} alt="" className="w-full rounded-(--r-media) bg-muted object-cover" />
            </div>
          )}

          <div className="mx-auto max-w-[660px] px-5 pt-10 sm:px-0 sm:pt-12">
            <div
              className="article-body reading"
              // stored sanitized; cleaned again here so the page never trusts the database alone
              dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(article.content_html) }}
            />
          </div>
        </article>

        <footer className="mx-auto mt-14 max-w-[660px] px-5 sm:px-0">
          <div className="border-t border-foreground border-b py-8">
            <p className="font-serif text-[34px] leading-none tracking-[-0.022em] sm:text-[40px]">That&rsquo;s the piece.</p>
            <p className="mt-2.5 font-serif text-[18px] leading-[1.45] text-ink-2">
              {authed ? "Your readers can reply from wherever they follow you." : "Reply if it moved you, or moved you to disagree."}
            </p>
          </div>
          {!authed ? (
            <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domain} />
          ) : (
            <div className="flex items-start gap-4 py-8">
              <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={48} />
              <div className="min-w-0 flex-1">
                <Link href="/" className="font-serif text-[24px] leading-none tracking-[-0.015em] hover:underline">
                  {profile.name}
                </Link>
                <p className="mt-1.5 text-[13px] text-muted-foreground">{domain}</p>
                {profile.bio && <p className="mt-2.5 font-serif text-[17px] leading-[1.45] text-ink-2">{profile.bio}</p>}
              </div>
            </div>
          )}
        </footer>
      </main>
    </div>
  );
}
