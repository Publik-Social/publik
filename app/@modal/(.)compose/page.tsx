import { PostComposer } from "@/app/compose/post-composer";
import { ComposeOverlay } from "@/components/compose-overlay";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { defaultVisibility } from "@/lib/privacy";

/**
 * A click on New post / Media from inside the app: the composer opens over
 * the page she's on (the split home stays visible behind it) while the URL
 * becomes /compose. Hard loads render the full page route. Stories and
 * essays have their own full-screen editors, so they aren't intercepted.
 */
export default async function InterceptedCompose({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  if (kind || !(await isAuthed())) return null;
  const profile = getProfile();
  return (
    <ComposeOverlay>
      <PostComposer overlay defaultAudience={defaultVisibility()} me={{ name: profile.name || config.actorName || config.handle, avatarUrl: profile.avatarUrl }} />
    </ComposeOverlay>
  );
}
