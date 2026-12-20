import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import ComposeForm from "./compose-form";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { defaultVisibility } from "@/lib/privacy";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={getProfile()} current="compose" unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="New post" />
        <div className={`${measure} pt-7 sm:pt-9`}>
          <section aria-label="New post">
            <ComposeForm initialKind={kind} defaultAudience={defaultVisibility()} />
          </section>
        </div>
      </div>
    </main>
  );
}
