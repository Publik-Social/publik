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
import { withOpening } from "@/lib/article-page";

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
            className="-ml-2 flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
          </Link>
          <span className="min-w-0 flex-1 truncate text-[13.5px] text-muted-foreground">{host}</span>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-[38px] items-center gap-1.5 rounded-lg border border-foreground px-3.5 text-sm font-medium transition-colors hover:bg-muted"
          >
            Original <ExternalLink className="size-3.5" />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-5 sm:px-7">
        <article>
          <header className="pt-10 sm:pt-16">
            <p className="font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">
              Essay{minutes ? ` · ${minutes} min` : ""} · {host}
            </p>
            <h1 className="mt-4 max-w-[920px] font-serif text-[46px] leading-[0.98] tracking-[-0.022em] text-balance sm:text-[72px] sm:leading-[0.95] lg:text-[84px]">
              {article.title}
            </h1>
            {article.summary && (
              <p className="mt-5 max-w-[760px] font-serif text-[21px] leading-[1.35] text-pretty text-ink-2 italic sm:text-[25px]">{article.summary}</p>
            )}
            <div className="mt-8 flex items-center gap-3.5 border-t border-b border-t-foreground py-4">
              <ActorAvatar src={author.avatar} name={author.name} handle={author.handle} size={40} />
              <span className="min-w-0 flex-1 leading-tight">
                {href ? (
                  <Link href={href} className="block truncate text-[14.5px] font-semibold hover:underline">
                    {name}
                  </Link>
                ) : (
                  <span className="block truncate text-[14.5px] font-semibold">{name}</span>
                )}
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13.5px] text-muted-foreground">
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
            <img src={article.image} alt="" className="mt-10 w-full rounded-(--r-media) bg-muted object-cover" />
          )}

          {article.html ? (
            // sanitized with the strict allowlist for other people's HTML (lib/remote-article)
            <div className="article-body reading mx-auto mt-10 max-w-[660px] sm:mt-12" dangerouslySetInnerHTML={{ __html: withOpening(article.html) }} />
          ) : (
            <p className="mx-auto mt-10 max-w-[660px] font-serif text-[19px] text-muted-foreground">Only the title arrived here. The article itself is on {host}.</p>
          )}
        </article>

        <footer className="mx-auto mt-14 max-w-[660px] border-t border-foreground pt-6">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-[38px] items-center gap-1.5 rounded-lg bg-primary px-4 text-[14.5px] font-medium text-primary-foreground hover:bg-primary/90"
          >
            Read on {host} <ExternalLink className="size-3.5" />
          </a>
        </footer>
      </main>
    </div>
  );
}
