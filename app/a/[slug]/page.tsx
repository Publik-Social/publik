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

  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-[720px] items-center gap-2 px-3 sm:px-5">
          <Link
            href="/"
            aria-label="Back"
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <span className="min-w-0 flex-1">
            <Brand name={profile.name} domain={domainOf(config.displayHandle)} />
          </span>
          <ThemeToggle />
          {authed && (
            <Link
              href={`/write/${article.id}`}
              className="flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <PenLine className="size-4" /> Edit
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-4 sm:px-6">
        <article>
          <header className="pt-8 sm:pt-12">
            <h1 className="text-balance text-[2rem] font-bold leading-[1.15] tracking-tight sm:text-[2.6rem]">{article.title}</h1>
            {article.subtitle && (
              <p className="mt-3 text-pretty text-[1.2rem] leading-[1.45] text-muted-foreground sm:text-[1.35rem]">{article.subtitle}</p>
            )}
            <div className="mt-6 flex items-center gap-3 border-y py-4">
              <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={40} />
              <span className="min-w-0 flex-1 leading-tight">
                <Link href="/" className="block truncate text-[15px] font-semibold hover:underline">
                  {profile.name}
                </Link>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                  {article.published_at && <time dateTime={article.published_at}>{longDate(article.published_at)}</time>}
                  <span aria-hidden>·</span>
                  <span>{minutes} min read</span>
                  {article.edited_at && (
                    <>
                      <span aria-hidden>·</span>
                      <span title={`Edited ${longDate(article.edited_at)}`}>edited</span>
                    </>
                  )}
                  {article.visibility === "private" && (
                    <span className="flex items-center gap-1" title="Followers only">
                      <Lock className="size-3" /> Followers only
                    </span>
                  )}
                </span>
              </span>
            </div>
          </header>

          {article.cover_media_id && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={`/api/media/${article.cover_media_id}`}
              alt=""
              className="mt-8 w-full rounded-2xl bg-muted object-cover sm:-mx-6 sm:w-[calc(100%+3rem)] sm:max-w-none"
            />
          )}

          <div
            className="article-body mt-8"
            // stored sanitized; cleaned again here so the page never trusts the database alone
            dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(article.content_html) }}
          />
        </article>

        <footer className="mt-14 flex flex-col gap-4 border-t pt-8">
          <div className="flex items-start gap-3">
            <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={48} />
            <div className="min-w-0 flex-1">
              <Link href="/" className="text-[16px] font-semibold hover:underline">
                {profile.name}
              </Link>
              <p className="text-[13px] text-muted-foreground">{config.displayHandle}</p>
              {profile.bio && <p className="mt-2 text-[15px] leading-[1.55]">{profile.bio}</p>}
            </div>
          </div>
          {!authed && <FollowCta handle={config.displayHandle} />}
        </footer>
      </main>
    </div>
  );
}
