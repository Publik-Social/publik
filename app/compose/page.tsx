import { myGroups } from "@/lib/joined-groups";
import { AppHeader } from "@/components/app-header";
import { StoryEditor } from "./story-editor";
import { PostBox } from "@/components/post-box";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { defaultVisibility } from "@/lib/privacy";
import { cardToShare } from "@/lib/link-cards";
import { safeUrl } from "@/lib/people-href";
import { quoteToWrite } from "@/lib/quotes";
import { firstPost } from "@/lib/first-post";
import { countFollowers } from "@/lib/followers";
import { podcastForComposer } from "@/lib/podcast";
import { defaultPostLanguage, readLanguages } from "@/lib/languages";
import { countArticleDrafts } from "@/lib/articles";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

/**
 * New post, as a page (a hard load or a shared link; a click from the app
 * opens the same composer over the page instead, see @modal/(.)compose).
 * Phones get the composer full screen; from sm up it's a card under the
 * header. ?kind=story opens the story editor, ?kind=article goes to /write.
 */
export default async function ComposePage({ searchParams }: { searchParams: Promise<{ kind?: string; ask?: string; to?: string; share?: string; quote?: string }> }) {
  const { kind, ask, to, share, quote } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  if (kind === "article") redirect("/write");
  const profile = getProfile();
  const link = safeUrl(share);
  const quoting = quote ? quoteToWrite(quote) : null;
  // a post that may not be quoted, or isn't known here, is passed on as a link
  const may = quoting?.may === "yes" || quoting?.may === "ask";
  const other = quoting ? quoting.card.url : safeUrl(quote);
  const shared = link ? cardToShare(link) : other && !may ? cardToShare(other) : null;
  if (kind === "story") return <StoryEditor author={profile.name || config.actorName || config.handle} />;
  return (
    <main className="min-h-dvh sm:pb-24">
      <div className="max-sm:hidden">
        <AppHeader handle={config.displayHandle} me={profile} current="compose" unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" tabs={false} folio={{ section: "New post" }} />
      </div>
      <section
        aria-label="New post"
        className="flex min-h-dvh flex-col bg-background sm:mx-auto sm:mt-10 sm:min-h-0 sm:w-[min(92vw,600px)] sm:overflow-hidden sm:rounded-(--r-panel) sm:bg-card sm:shadow-xl sm:ring-1 sm:ring-border"
      >
        <PostBox box="full" drafts={countArticleDrafts()} podcast={podcastForComposer()} first={{ ...firstPost(), empty: false }} followers={countFollowers()} asking={ask === "1"} defaultAudience={defaultVisibility()} defaultLanguage={defaultPostLanguage()} myLanguages={readLanguages()} groups={myGroups()} initialGroup={to ?? ""} share={shared} quoting={quoting} key={shared?.url ?? quote} />
      </section>
    </main>
  );
}
