import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock, PenLine } from "lucide-react";
import { AppHeader, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { HeaderFollow } from "@/components/header-follow";
import { isLocked } from "@/lib/follow-requests";
import { ReadingProgress } from "@/components/reading-progress";
import { ReactionBar, ReplyList } from "@/components/reading-footer";
import { frame } from "@/components/page-frame";
import { moreFrom, repliesTo, withOpening } from "@/lib/article-page";
import { withFootnotes, withoutFootnoteLinks } from "@/lib/footnotes";
import { reactionsFor } from "@/lib/reactions";
import { requestClock } from "@/lib/relative";
import { getArticleBySlug, readingMinutes, isNewsletter, openingLine, sanitizeArticleHtml, wholeHtml, type ArticleRow } from "@/lib/articles";
import { isAuthed } from "@/lib/auth";
import { countReaders, getsEssays } from "@/lib/email/readers";
import { mailingFor } from "@/lib/email/mailings";
import { EssayBody } from "@/components/essay-body";
import { withPlayers } from "@/lib/essay-videos";
import { withEvents } from "@/lib/events/invitation";
import { linkHashtags } from "@/lib/hashtags";
import { EssayEmailBar } from "@/components/essay-email-bar";
import { emailOn } from "@/lib/email/config";
import { euros, supportOpen, supportSettings } from "@/lib/support/config";
import { readingAs } from "@/lib/support/reading";
import { SUPPORTERS_LINE } from "@/lib/supporters-line";
import { emailMeEssaysAction, stopReadingAction } from "@/app/support/actions";
import { Picks } from "@/components/picks";
import { shownPicks } from "@/lib/picks";
import { introductionsOn } from "@/lib/introductions";
import { placeInSeries } from "@/lib/series";
import { SupportersGate } from "@/components/supporters-gate";
import { SupportCta } from "@/components/support-cta";
import { CommentedText, Commenting, CommentList, HighlightsSwitch } from "@/components/commenting";
import { commenter, commentsOn, commentsOpen, passedOn, sentLine } from "@/lib/comments";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { buttonVariants } from "@/components/ui/button";

/**
 * The reading page for an article: /a/{slug}. This is the article's `url`
 * in the fediverse, the link people share, and what link previews read
 * (Open Graph). Same gate as /posts/[id]: followers-only articles are for
 * her alone on the web.
 */

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ thanks?: string; from?: string }> };

async function readable(slug: string): Promise<ArticleRow | null> {
  const article = getArticleBySlug(decodeURIComponent(slug));
  if (!article) return null;
  if (article.visibility === "private" && !(await isAuthed())) return null;
  return article;
}

const one = (value: unknown) => (typeof value === "string" ? value : undefined);
const everyoneReads = (a: ArticleRow) => a.published_at != null && a.visibility === "public";
const origin = () => config.origin.replace(/\/$/, "");

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await readable(slug);
  // nothing about a hidden article goes into the page head
  if (!article) return {};
  const profile = getProfile();
  const description = article.subtitle ?? openingLine(article, 200);
  const url = `${origin()}/a/${article.slug}`;
  // a friend's link says in the chat which words it's about, and stays out of search
  const line = sentLine(article, one((await searchParams).from));
  const cover = article.cover_media_id ? `${origin()}/api/media/${article.cover_media_id}` : null;
  return {
    title: article.title,
    description,
    ...(line && { robots: { index: false } }),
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
      title: line?.quote ? `“${line.quote.length > 180 ? `${line.quote.slice(0, 180).trimEnd()}…` : line.quote}”` : article.title,
      description: line?.quote ? article.title : description,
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

/** The essay's pictures load as the reader gets near them. */
const withLazyPictures = (html: string) => html.replaceAll("<img ", '<img loading="lazy" ');

export default async function ArticlePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const found = getArticleBySlug(decodeURIComponent(slug));
  if (!found) notFound();
  const article = await readable(slug);
  // a followers-only article sends visitors to her page
  if (!article) redirect("/");
  const authed = await isAuthed();
  const profile = getProfile();
  // for supporters: everyone else gets the opening, and nothing of the rest is sent to their browser
  const paid = article.rest_html != null;
  const reader = paid && !authed ? await readingAs() : null;
  const supporter = reader != null;
  const whole = !paid || authed || supporter;
  const minutes = readingMinutes(wholeHtml(article));
  const picks = shownPicks(article.id);
  const newsletter = isNewsletter(article);
  const kind = newsletter ? "Newsletter" : `Essay · ${minutes} min`;
  const counts = reactionsFor(article.id);
  const replies = repliesTo(article.id, { publicOnly: !authed });
  const part = everyoneReads(article) ? placeInSeries(article.id) : null;
  // the next part, and after the last one the way it is for any essay
  const next = part?.next ?? moreFrom(article);
  const mailing = authed ? mailingFor(article.id) : null;
  const now = requestClock();

  const domain = domainOf(config.displayHandle);
  const first = profile.name.split(/\s+/)[0];
  const url = `${origin()}/a/${article.slug}`;
  // stored sanitized; cleaned again here so the page never trusts the database alone
  // pull quotes carry no credit: they are from this essay, and repeating the title we just read is noise
  // footnotes are matched over the whole essay: a number in the opening can have its note in the rest
  const cleaned = withOpening(sanitizeArticleHtml(article.content_html));
  const noted = withLazyPictures(withFootnotes(article.rest_html == null ? cleaned : `${cleaned}${SUPPORTERS_LINE}${sanitizeArticleHtml(article.rest_html)}`));
  const [opened, after = ""] = article.rest_html == null ? [noted] : noted.split(SUPPORTERS_LINE);
  const opening = whole ? opened : withoutFootnoteLinks(opened);
  const rest = whole ? after : "";
  const query = await searchParams;
  const thanks = supporter && query.thanks === "1";
  const line = sentLine(article, one(query.from));
  const comments = commentsOn(article.id, { writer: authed, whole });
  const who = await commenter(authed);
  const everyone = everyoneReads(article);
  const body = !paid ? opening : `${opening}${authed ? SUPPORTERS_LINE : '<div id="rest" class="scroll-mt-24"></div>'}${rest}`;
  // visitors react from their own app (the follow box); she sees who did in Activity
  const reactHref = authed ? "/activity" : "#follow";

  const text = (html: string) => {
    const placed = withEvents(withPlayers(linkHashtags(html)), now);
    return { html: placed.html, events: placed.events, authed };
  };

  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={profile}
        authed={authed}
        tabs={false}
        back="/"
        folio={{ section: kind, detail: authed ? undefined : domainOf(config.displayHandle) }}
        action={
          authed ? (
            <Link
              href={`/write/${article.id}`}
              className={buttonVariants({ variant: "secondary", className: "max-sm:h-[34px] max-sm:px-3 max-sm:text-[14px]" })}
            >
              <PenLine className="size-4" strokeWidth={1.5} /> Edit
            </Link>
          ) : (
            <HeaderFollow first={first} />
          )
        }
      >
        <ReadingProgress target="essay" />
      </AppHeader>

      {mailing && <EssayEmailBar mailing={mailing} readers={countReaders().confirmed} />}

      <main>
        <Commenting
          essay={article.id}
          title={article.title}
          writer={profile.name}
          face={profile.avatarUrl}
          comments={comments}
          who={who}
          open={article.published_at != null && (authed || commentsOpen(article))}
          sendable={everyone}
          byEmail={commentsOpen(article)}
        >
        <article id="essay">
          <header className={`${frame} pt-7 sm:pt-[60px]`}>
            <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
              <span className="text-highlight">{kind}</span>
              {part && (
                <Link href={`/series/${part.slug}`} className="text-muted-foreground hover:text-foreground">
                  Part {part.part} of {part.of} · {part.name}
                </Link>
              )}
              {paid && <span className="text-muted-foreground">For supporters</span>}
              {article.visibility === "private" && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Lock className="size-3" strokeWidth={2} /> Followers
                </span>
              )}
            </p>
            <h1 className="essay-title mt-2.5 max-w-[920px] font-serif text-[44px] leading-[1.02] tracking-[-0.025em] text-balance sm:mt-4 sm:text-[64px] sm:leading-[1] sm:tracking-[-0.03em] lg:text-[84px] lg:leading-[0.98]">
              {article.title}
            </h1>
            {article.subtitle && (
              <p className="mt-3.5 max-w-[640px] font-serif text-[19px] leading-[1.4] text-pretty text-ink-2 [font-variation-settings:'opsz'_20] sm:mt-5 sm:text-[23px] sm:leading-[1.38]">
                {article.subtitle}
              </p>
            )}
            {/* a colophon, not a profile card: the domain is in the header, the avatar in the follow box, Share in the footer */}
            <div className="mt-6 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-foreground pt-2.5 sm:mt-8">
              <p className="text-[15px] font-medium">
                By{" "}
                <Link href="/" className="hover:underline">
                  {profile.name}
                </Link>
              </p>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <HighlightsSwitch />
              {article.published_at && (
                <p className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase tabular-nums">
                  <time dateTime={article.published_at}>{monoDate(article.published_at)}</time>
                  {article.edited_at && <span title={`Edited ${longDate(article.edited_at)}`}> · Edited</span>}
                </p>
              )}
              </span>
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

          <div className="mx-auto max-w-(--measure) px-(--gutter) pt-[30px] [--measure:640px] sm:px-0 sm:pt-12">
            {line && (
              <div className="mb-9 border-b pb-7">
                <p className="text-[15px] font-medium">{line.name} sent you this{line.quote ? "" : " essay"}</p>
                {!line.quote && line.words && <p className="mt-2 font-serif text-[27px] leading-[1.22] tracking-[-0.018em] break-words whitespace-pre-line text-pretty">{line.words}</p>}
              </div>
            )}
            <CommentedText line={line?.quote ? line : null}>
            {newsletter && !body ? null : whole && !thanks ? (
              <EssayBody className={`article-body ${newsletter ? "" : "reading"}`} {...text(body)} />
            ) : (
              <EssayBody className={`article-body cut ${whole ? "" : "opening "}reading`} {...text(opening)} />
            )}
            {thanks && (
              <>
                <p id="rest" role="status" className="my-8 scroll-mt-24 rounded-(--r-panel) border bg-card px-[22px] py-5 font-serif text-[18px] leading-[1.45] text-ink-2">
                  <span className="font-medium text-foreground">Thank you for supporting {first}.</span> Here is the rest. Every other essay is open to you too, and your receipt is in your inbox.
                </p>
                <EssayBody className="article-body reading" {...text(rest)} />
              </>
            )}
            </CommentedText>
            {!whole && <SupportersGate first={first} slug={article.slug!} from={supportOpen() ? euros(supportSettings().amounts[0] * 100) : null} byEmail={emailOn()} />}
            {picks.items.length > 0 && <Picks {...picks} heading={newsletter ? "" : picks.heading} className={newsletter ? (body ? "mt-9" : "") : "mt-12 border-t pt-9"} />}
          </div>
        </article>

        <footer className="mx-auto mt-12 max-w-[640px] px-(--gutter) sm:mt-14 sm:px-0">
          <ReactionBar counts={counts} replies={replies.length} href={reactHref} url={url} title={article.title} />

          <div className={`border-b pb-7 ${whole ? "pt-[30px]" : "pt-1.5"}`}>
            {whole && (
              <>
                <p className="headline font-serif text-[34px] leading-none tracking-[-0.022em] sm:text-[40px]">That&rsquo;s the piece.</p>
                <p className="mt-2 font-serif text-[18px] leading-[1.45] text-ink-2">
                  {authed ? "Your followers can reply from wherever they follow you." : "Reply if it moved you, or moved you to disagree."}
                </p>
              </>
            )}
            {next && (
              <p className="mt-[18px] flex flex-wrap items-baseline gap-x-2.5 gap-y-1 max-sm:flex-col max-sm:items-start">
                <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
                  {part?.next ? `Part ${part.part + 1} of ${part.of}` : `More from ${first} · ${shortDate(next.published_at)}`}
                </span>
                <Link href={`/a/${next.slug}`} className="font-serif text-[19px] leading-snug hover:underline hover:decoration-1 hover:underline-offset-4">
                  {next.title}
                </Link>
              </p>
            )}
          </div>

          {reader && emailOn() && (
            <form action={emailMeEssaysAction} className="mt-6 text-[14px] text-ink-2">
              <input type="hidden" name="slug" value={article.slug!} />
              {getsEssays(reader) ? (
                "New essays come to you by email, in full."
              ) : (
                <>
                  Rather read in your inbox?{" "}
                  <button type="submit" className="font-medium text-foreground underline underline-offset-4">
                    Email me new essays, in full
                  </button>
                </>
              )}
            </form>
          )}
          {supporter && (
            <form action={stopReadingAction} className={`${emailOn() ? "mt-2" : "mt-6"} text-[14px] text-ink-2`}>
              <input type="hidden" name="slug" value={article.slug!} />
              You&rsquo;re reading as a supporter.{" "}
              <button type="submit" className="font-medium text-foreground underline underline-offset-4">
                Sign out
              </button>
            </form>
          )}
          {!authed && whole && !supporter && supportOpen() && <SupportCta name={profile.name} />}
          {!authed && <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domain} approves={isLocked()} byEmail={emailOn()} />}

          {!authed && (who.is === "known" || supporter) && introductionsOn() && (
            <p className="mt-9 text-[14px] text-ink-2">
              Know somebody who would like {first}?{" "}
              <Link href={`/introduce?essay=${article.id}`} className="font-medium text-foreground underline underline-offset-4">
                Introduce {first} in your own words
              </Link>
            </p>
          )}
          <CommentList passed={authed ? passedOn(article.id) : []} className="mt-11" />
          <ReplyList replies={replies} now={now} className="mt-11" />

        </footer>
        </Commenting>
      </main>
    </div>
  );
}

/** "19 DEC 2026" for the byline (the mono label uppercases it) */
function monoDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(".", "");
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}
