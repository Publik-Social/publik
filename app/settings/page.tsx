import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import SettingsForm from "./settings-form";
import { config } from "@/lib/config";
import { isAuthed } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { approvalSwitch, countFollowRequests } from "@/lib/follow-requests";
import { defaultVisibility } from "@/lib/privacy";
import { ThemeToggle } from "@/components/theme-toggle";
import { logoutAction } from "@/app/actions";
import { availableUpdate, REPO_URL, VERSION } from "@/lib/version";

/** The wrench drawer: her identity (name, bio, avatar) — the actor behind the handle. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  const profile = getProfile();
  const update = availableUpdate();
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={profile} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Settings" />
        <div className={`${measure} flex flex-col gap-6 pt-7 sm:pt-9`}>
          <section aria-label="Your page">
            <SettingsForm
              initialName={profile.name}
              initialTagline={profile.tagline}
              initialBio={profile.bio}
              initialAvatarUrl={profile.avatarUrl}
              initialHeaderUrl={profile.headerUrl}
              initialFields={profile.fields}
              initialLocked={approvalSwitch()}
              initialAudience={defaultVisibility()}
              pendingRequests={countFollowRequests()}
              headerError={error === "header"}
              handle={config.displayHandle}
              justSaved={saved === "1"}
              avatarError={error === "avatar"}
            />
          </section>
          <section className="border-y py-3" aria-label="Your data">
            <div className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Download everything</span>
                <span className="block text-xs text-muted-foreground">
                  All your posts, photos, videos and followers in one file. Keep it as a backup, or use it to move to another
                  Publik.
                </span>
              </span>
              <a
                href="/api/export"
                download
                className="flex h-[38px] shrink-0 items-center rounded-lg border border-foreground px-4 text-[14.5px] font-medium whitespace-nowrap transition-colors hover:bg-muted"
              >
                Download
              </a>
            </div>
          </section>
          <section className="divide-y border-y" aria-label="This device">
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
                  className="flex h-[38px] shrink-0 items-center rounded-lg border border-foreground px-4 text-[14.5px] font-medium whitespace-nowrap transition-colors hover:bg-muted"
                >
                  Log out
                </button>
              </form>
            </div>
          </section>
          <section aria-label="Publik version">
            {update ? (
              <p className="rounded-xl bg-muted px-4 py-3 text-sm">
                A new version of Publik, {update.latest}, is available. You have {update.current}.{" "}
                <a href={update.notesUrl} className="underline underline-offset-4" target="_blank" rel="noreferrer">
                  What&apos;s new
                </a>{" "}
                ·{" "}
                <a href={`${REPO_URL}#updating`} className="underline underline-offset-4" target="_blank" rel="noreferrer">
                  How to update
                </a>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Publik {VERSION}</p>
            )}
          </section>
          <p className="text-xs text-muted-foreground">
            Your address, {config.displayHandle}, is how people follow you from other apps. It comes with the install, not
            this form.
          </p>
        </div>
      </div>
    </main>
  );
}
