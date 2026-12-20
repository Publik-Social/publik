import { AppHeader } from "@/components/app-header";
import ComposeForm from "./compose-form";
import { PostComposer } from "./post-composer";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { defaultVisibility } from "@/lib/privacy";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

/**
 * New post, as a page (a hard load or a shared link; a click from the app
 * opens the same composer over the page instead, see @modal/(.)compose).
 * Phones get the composer full screen; from sm up it's a card under the
 * header. ?kind=story opens the story editor, ?kind=article goes to /write.
 */
export default async function ComposePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  if (kind === "article") redirect("/write");
  const profile = getProfile();
  const me = { name: profile.name || config.actorName || config.handle, avatarUrl: profile.avatarUrl };
  if (kind === "story") {
    return (
      <main className="min-h-screen pb-24">
        <AppHeader handle={config.displayHandle} me={profile} current="compose" unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" />
        <div className="mx-auto max-w-(--measure) px-(--gutter) pt-8">
          <ComposeForm initialKind="story" defaultAudience={defaultVisibility()} />
        </div>
      </main>
    );
  }
  return (
    <main className="min-h-dvh sm:pb-24">
      <div className="max-sm:hidden">
        <AppHeader handle={config.displayHandle} me={profile} current="compose" unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" tabs={false} />
      </div>
      <section
        aria-label="New post"
        className="flex min-h-dvh flex-col bg-background sm:mx-auto sm:mt-10 sm:min-h-0 sm:w-[min(92vw,600px)] sm:overflow-hidden sm:rounded-(--r-panel) sm:bg-card sm:shadow-xl sm:ring-1 sm:ring-border"
      >
        <PostComposer defaultAudience={defaultVisibility()} me={me} />
      </section>
    </main>
  );
}
