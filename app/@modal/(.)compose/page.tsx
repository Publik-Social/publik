import { myGroups } from "@/lib/joined-groups";
import { redirect } from "next/navigation";
import { PostBox } from "@/components/post-box";
import { StoryEditor } from "@/app/compose/story-editor";
import { ComposeOverlay } from "@/components/compose-overlay";
import { countArticleDrafts } from "@/lib/articles";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { defaultVisibility } from "@/lib/privacy";
import { cardToShare } from "@/lib/link-cards";
import { safeUrl } from "@/lib/people-href";
import { quoteToWrite } from "@/lib/quotes";
import { firstPost } from "@/lib/first-post";
import { countFollowers } from "@/lib/followers";
import { podcastForComposer } from "@/lib/podcast";
import { defaultPostLanguage, readLanguages } from "@/lib/languages";

/**
 * A click on New post / Media from inside the app: the composer opens over
 * the page she's on (the split home stays visible behind it) while the URL
 * becomes /compose. Hard loads render the full page route. ?kind=story
 * opens the full-screen story editor over the page; essays go to /write.
 */
export default async function InterceptedCompose({ searchParams }: { searchParams: Promise<{ kind?: string; ask?: string; to?: string; share?: string; quote?: string }> }) {
  const { kind, ask, to, share, quote } = await searchParams;
  if (!(await isAuthed())) return null;
  if (kind === "article") redirect("/write");
  const profile = getProfile();
  const link = safeUrl(share);
  const quoting = quote ? quoteToWrite(quote) : null;
  // a post that may not be quoted, or isn't known here, is passed on as a link
  const may = quoting?.may === "yes" || quoting?.may === "ask";
  const other = quoting ? quoting.card.url : safeUrl(quote);
  const shared = link ? cardToShare(link) : other && !may ? cardToShare(other) : null;
  const name = profile.name || config.actorName || config.handle;
  // the story editor is full screen on its own
  if (kind === "story") return <StoryEditor author={name} />;
  return (
    <ComposeOverlay>
      <PostBox box="full" drafts={countArticleDrafts()} podcast={podcastForComposer()} first={{ ...firstPost(), empty: false }} followers={countFollowers()} asking={ask === "1"} overlay defaultAudience={defaultVisibility()} defaultLanguage={defaultPostLanguage()} myLanguages={readLanguages()} groups={myGroups()} initialGroup={to ?? ""} share={shared} quoting={quoting} key={shared?.url ?? quote} />
    </ComposeOverlay>
  );
}
