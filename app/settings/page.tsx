import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import SettingsForm from "./settings-form";
import { config } from "@/lib/config";
import { isAuthed } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { approvalSwitch, countFollowRequests } from "@/lib/follow-requests";
import { isPrivate, publicByDefault } from "@/lib/privacy";
import { ThemeToggle } from "@/components/theme-toggle";
import { logoutAction } from "@/app/actions";

/** The wrench drawer: her identity (name, bio, avatar) — the actor behind the handle. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  const profile = getProfile();
  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed />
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
            <h1 className="font-display text-[30px] leading-none tracking-[-0.022em]">Settings</h1>
          </div>
          <section className="surface p-5 sm:p-6">
            <SettingsForm
              initialName={profile.name}
              initialTagline={profile.tagline}
              initialBio={profile.bio}
              initialAvatarUrl={profile.avatarUrl}
              initialHeaderUrl={profile.headerUrl}
              initialFields={profile.fields}
              initialLocked={approvalSwitch()}
              initialPrivate={isPrivate()}
              initialPublicByDefault={publicByDefault()}
              pendingRequests={countFollowRequests()}
              headerError={error === "header"}
              handle={config.displayHandle}
              justSaved={saved === "1"}
              avatarError={error === "avatar"}
            />
          </section>
          <section className="surface divide-y px-5 sm:px-6" aria-label="This device">
            <div className="flex items-center justify-between gap-4 py-3">
              <span>
                <span className="block text-sm font-medium">Dark mode</span>
                <span className="block text-xs text-muted-foreground">Remembered on this device.</span>
              </span>
              <ThemeToggle className="border" />
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <span>
                <span className="block text-sm font-medium">Log out</span>
                <span className="block text-xs text-muted-foreground">Your page stays up; you just leave this browser.</span>
              </span>
              {/* a form, never a link: production prefetches links, and a prefetched
                  sign-out would log her out the moment the page appears */}
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="flex h-[38px] shrink-0 items-center rounded-lg border border-foreground px-4 text-[14px] font-medium whitespace-nowrap transition-colors hover:bg-muted"
                >
                  Log out
                </button>
              </form>
            </div>
          </section>
          <p className="px-1 text-xs text-muted-foreground">
            Your address, {config.displayHandle}, is how people follow you from other apps. It comes with the install, not
            this form.
          </p>
        </div>
      </div>
    </main>
  );
}
