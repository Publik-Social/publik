import { joinedGroups } from "@/lib/joined-groups";
import { redirect } from "next/navigation";
import { PostComposer } from "@/app/compose/post-composer";
import { StoryEditor } from "@/app/compose/story-editor";
import { ComposeOverlay } from "@/components/compose-overlay";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { defaultVisibility } from "@/lib/privacy";
import { firstPost } from "@/lib/first-post";
import { podcastForComposer } from "@/lib/podcast";
import { defaultPostLanguage, readLanguages } from "@/lib/languages";

/**
 * A click on New post / Media from inside the app: the composer opens over
 * the page she's on (the split home stays visible behind it) while the URL
 * becomes /compose. Hard loads render the full page route. ?kind=story
 * opens the full-screen story editor over the page; essays go to /write.
 */
export default async function InterceptedCompose({ searchParams }: { searchParams: Promise<{ kind?: string; ask?: string; to?: string }> }) {
  const { kind, ask, to } = await searchParams;
  if (!(await isAuthed())) return null;
  if (kind === "article") redirect("/write");
  const profile = getProfile();
  const name = profile.name || config.actorName || config.handle;
  // the story editor is full screen on its own
  if (kind === "story") return <StoryEditor author={name} />;
  return (
    <ComposeOverlay>
      <PostComposer podcast={podcastForComposer()} askAudience={firstPost().ask} asking={ask === "1"} overlay defaultAudience={defaultVisibility()} defaultLanguage={defaultPostLanguage()} myLanguages={readLanguages()} groups={joinedGroups()} initialGroup={to ?? ""} me={{ name, avatarUrl: profile.avatarUrl }} />
    </ComposeOverlay>
  );
}
