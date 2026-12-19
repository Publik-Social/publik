import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { LikeButton } from "@/components/like-button";
import { isAuthed } from "@/lib/auth";
import { textFromHtml } from "@/lib/articles";
import { likedUris } from "@/lib/likes";
import { profileHref } from "@/lib/people-href";
import { readingMinutesOfText } from "@/lib/posts";
import { getRemoteArticle } from "@/lib/remote-article";

export const metadata = { title: "Read" };

/**
 * Someone's article from her Feed, read here in Publik's reading layout
 * instead of a new tab. Only for her: it shows what arrived in her inbox.
 */
export default async function ReadPage({ searchParams }: { searchParams: Promise<{ uri?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { uri } = await searchParams;
  if (!uri || !/^https?:\/\//.test(uri)) notFound();
  const article = getRemoteArticle(uri);
  if (!article) notFound();

  const host = new URL(article.url).host;
  const minutes = article.html ? readingMinutesOfText(textFromHtml(article.html)) : null;
  const author = article.author;
  const href = profileHref(author.handle, author.uri);
  const name = author.name ?? author.handle ?? new URL(author.uri).host;
  const date = article.published
    ? new Date(article.published).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : null;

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
          <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">{host}</span>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            Original <ExternalLink className="size-3.5" />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-4 sm:px-6">
        <article>
          <header className="pt-8 sm:pt-12">
            <h1 className="text-balance text-[2rem] font-bold leading-[1.15] tracking-tight sm:text-[2.6rem]">{article.title}</h1>
            {article.summary && (
              <p className="mt-3 text-pretty text-[1.2rem] leading-[1.45] text-muted-foreground sm:text-[1.35rem]">{article.summary}</p>
            )}
            <div className="mt-6 flex items-center gap-3 border-y py-4">
              <ActorAvatar src={author.avatar} name={author.name} handle={author.handle} size={40} />
              <span className="min-w-0 flex-1 leading-tight">
                {href ? (
                  <Link href={href} className="block truncate text-[15px] font-semibold hover:underline">
                    {name}
                  </Link>
                ) : (
                  <span className="block truncate text-[15px] font-semibold">{name}</span>
                )}
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                  {author.handle && <span className="truncate">{author.handle}</span>}
                  {date && (
                    <>
                      {author.handle && <span aria-hidden>·</span>}
                      <span>{date}</span>
                    </>
                  )}
                  {minutes && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{minutes} min read</span>
                    </>
                  )}
                </span>
              </span>
              <LikeButton objectUri={article.objectUri} initialLiked={likedUris().includes(article.objectUri)} />
            </div>
          </header>

          {article.image && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={article.image} alt="" className="mt-8 w-full rounded-2xl bg-muted object-cover sm:-mx-6 sm:w-[calc(100%+3rem)] sm:max-w-none" />
          )}

          {article.html ? (
            // sanitized with the strict allowlist for other people's HTML (lib/remote-article)
            <div className="article-body mt-8" dangerouslySetInnerHTML={{ __html: article.html }} />
          ) : (
            <p className="mt-8 text-[15px] text-muted-foreground">Only the title arrived here. The article itself is on {host}.</p>
          )}
        </article>

        <footer className="mt-12 border-t pt-6">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Read on {host} <ExternalLink className="size-3.5" />
          </a>
        </footer>
      </main>
    </div>
  );
}
