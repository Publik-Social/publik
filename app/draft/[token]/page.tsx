import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { CommentedText, Commenting, CommentList, HighlightsSwitch } from "@/components/commenting";
import { EssayBody } from "@/components/essay-body";
import { frame } from "@/components/page-frame";
import { Picks } from "@/components/picks";
import { buttonVariants } from "@/components/ui/button";
import { commentOnDraftAction } from "@/app/draft/actions";
import { withOpening } from "@/lib/article-page";
import { readingMinutes, sanitizeArticleHtml } from "@/lib/articles";
import { isAuthed } from "@/lib/auth";
import { commentsOnDraft } from "@/lib/comments";
import { config } from "@/lib/config";
import { withPlayers } from "@/lib/essay-videos";
import { withFootnotes } from "@/lib/footnotes";
import { shownPicks } from "@/lib/picks";
import { getProfile } from "@/lib/profile";
import { draftByToken } from "@/lib/shared-drafts";
import { withoutSupportersLine } from "@/lib/supporters-line";

type Props = { params: Promise<{ token: string }> };

/** Not for search engines, and the link isn't passed on to the pages it links to. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const draft = draftByToken((await params).token);
  return { title: draft && !draft.published_at ? `Draft: ${draft.title}` : undefined, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** A draft somebody was given the link to: read it, and comment in the text. */
export default async function SharedDraftPage({ params }: Props) {
  const { token } = await params;
  const draft = draftByToken(token);
  if (!draft) notFound();
  if (draft.published_at) redirect(draft.visibility === "public" && draft.slug ? `/a/${draft.slug}` : "/");
  const authed = await isAuthed();
  const profile = getProfile();
  const html = withPlayers(withFootnotes(withOpening(sanitizeArticleHtml(withoutSupportersLine(draft.content_html)))));
  const picks = shownPicks(draft.id);
  return (
    <div className="min-h-screen overflow-x-clip pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={profile}
        authed={authed}
        tabs={false}
        back={authed ? `/write/${draft.id}` : undefined}
        folio={{ section: `Draft · ${readingMinutes(draft.content_html)} min` }}
        action={
          authed ? (
            <Link href={`/write/${draft.id}`} className={buttonVariants({ variant: "secondary" })}>
              Edit
            </Link>
          ) : undefined
        }
      />
      <main>
        <Commenting
          essay={draft.id}
          title={draft.title}
          writer={profile.name}
          face={profile.avatarUrl}
          comments={commentsOnDraft(draft.id)}
          who={authed ? { is: "writer" } : { is: "guest" }}
          open
          sendable={false}
          byEmail={false}
          post={commentOnDraftAction.bind(null, token)}
        >
          <article id="essay">
            <header className={`${frame} pt-7 sm:pt-[60px]`}>
              <h1 className="essay-title max-w-[920px] font-serif text-[44px] leading-[1.02] tracking-[-0.025em] text-balance sm:text-[64px] sm:leading-[1] sm:tracking-[-0.03em]">{draft.title}</h1>
              {draft.subtitle && <p className="mt-3.5 max-w-[640px] font-serif text-[19px] leading-[1.4] text-pretty text-ink-2 sm:mt-5 sm:text-[23px]">{draft.subtitle}</p>}
              <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-foreground pt-3 sm:mt-8">
                <p className="text-[15px] font-medium">A draft by {profile.name}</p>
                <HighlightsSwitch />
              </div>
            </header>
            {draft.cover_media_id && (
              <figure className="mx-auto mt-6 max-w-[1120px] sm:mt-10 sm:px-7">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/media/${draft.cover_media_id}`} alt="" className="aspect-[4/3] w-full bg-muted object-cover sm:aspect-[21/9] sm:rounded-(--r-media)" />
              </figure>
            )}
            <div className="mx-auto max-w-(--measure) px-(--gutter) pt-[30px] [--measure:640px] sm:px-0 sm:pt-12">
              {!authed && <p className="mb-8 border-l-[3px] border-mark-strong pl-4 font-serif text-[18px] leading-[1.45] text-ink-2">This isn&rsquo;t published yet. Mark the words you want to say something about, and comment.</p>}
              <CommentedText>
                <EssayBody className="article-body reading" html={html} />
              </CommentedText>
              {picks.items.length > 0 && <Picks {...picks} className="mt-12 border-t pt-9" />}
            </div>
          </article>
          <footer className="mx-auto mt-12 max-w-[640px] px-(--gutter) sm:mt-14 sm:px-0">
            <CommentList />
          </footer>
        </Commenting>
      </main>
    </div>
  );
}
