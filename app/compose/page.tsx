import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import ComposeForm from "./compose-form";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { defaultVisibility, isPrivate } from "@/lib/privacy";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <AppHeader handle={config.displayHandle} me={getProfile()} current="compose" unread={unreadCount()} activity={unreadActivityCounts().total} authed />
      <div className="pane-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              aria-label="Back home"
              className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-5" />
            </Link>
            <h1 className="font-display text-[30px] leading-none tracking-[-0.022em]">New post</h1>
          </div>
          <section className="surface p-5 sm:p-6">
            <ComposeForm initialKind={kind} followersOnly={isPrivate()} defaultAudience={defaultVisibility()} />
          </section>
        </div>
      </div>
    </main>
  );
}
