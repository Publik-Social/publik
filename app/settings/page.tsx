import Link from "next/link";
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
import { showSensitive } from "@/lib/sensitive";
import { readLanguages } from "@/lib/languages";
import { defaultVisibility } from "@/lib/privacy";
import { ThemeToggle } from "@/components/theme-toggle";
import { changePasswordAction, logoutAction } from "@/app/actions";
import { passwordFromEnv } from "@/lib/auth";
import { PASSWORD_MIN } from "@/lib/setup";
import { availableUpdate, REPO_URL, VERSION } from "@/lib/version";
import { buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { MutedList } from "@/components/muted-list";
import { listMuted } from "@/lib/muted";

const PASSWORD_NOTES: Record<string, string> = {
  changed: "Password changed. Your other devices are signed out.",
  wrong: "That isn't your current password.",
  short: `Choose a new password with at least ${PASSWORD_MIN} characters.`,
  mismatch: "The two new passwords don't match.",
  wait: "Too many wrong tries. Wait 15 minutes, then try again.",
};

const passwordField = `${fieldClass} h-[38px] px-3`;

/** The wrench drawer: her identity (name, bio, avatar) — the actor behind the handle. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; password?: string }> }) {
  const { saved, error, password } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  const profile = getProfile();
  const update = availableUpdate();
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={profile} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "Settings" }} />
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
              initialShowSensitive={showSensitive()}
              initialReadLanguages={readLanguages()}
              initialAudience={defaultVisibility()}
              pendingRequests={countFollowRequests()}
              headerError={error === "header"}
              handle={config.displayHandle}
              justSaved={saved === "1"}
              avatarError={error === "avatar"}
            />
          </section>
          <section id="password" className="flex flex-col gap-3 border-t pt-5" aria-label="Password">
            <span>
              <span className="block text-sm font-medium">Password</span>
              <span className="block text-xs text-muted-foreground">
                {passwordFromEnv()
                  ? "Your password is set on your server (AUTH_PASSWORD), so change it there."
                  : "Changing it signs you out on your other devices."}
              </span>
            </span>
            {password && PASSWORD_NOTES[password] && (
              <p
                className={`rounded-xl px-3 py-2.5 text-sm ${password === "changed" ? "bg-muted" : "bg-destructive/10 text-destructive"}`}
              >
                {PASSWORD_NOTES[password]}
              </p>
            )}
            {!passwordFromEnv() && (
              <form action={changePasswordAction} className="grid gap-2 sm:grid-cols-3">
                <input type="password" name="current" required autoComplete="current-password" placeholder="Current password" aria-label="Current password" className={passwordField} />
                <input type="password" name="next" required minLength={PASSWORD_MIN} autoComplete="new-password" placeholder="New password" aria-label="New password" className={passwordField} />
                <input type="password" name="confirm" required minLength={PASSWORD_MIN} autoComplete="new-password" placeholder="New password again" aria-label="New password again" className={passwordField} />
                <button
                  type="submit"
                  className={buttonVariants({ variant: "secondary", className: "w-fit" })}
                >
                  Change password
                </button>
              </form>
            )}
          </section>
          <section id="muted" className="flex flex-col gap-2 border-t pt-5" aria-label="Muted and blocked">
            <span>
              <span className="block text-sm font-medium">Muted and blocked</span>
              <span className="block text-xs text-muted-foreground">
                Muted people are hidden from your feed and don&rsquo;t know it. Blocked people can&rsquo;t follow you, and their
                server is told.
              </span>
            </span>
            <MutedList people={listMuted()} />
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
                className={buttonVariants({ variant: "secondary" })}
              >
                Download
              </a>
            </div>
          </section>
          <section className="border-y py-3" aria-label="Groups">
            <div className="flex items-center justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Groups</span>
                <span className="block text-xs text-muted-foreground">
                  Run a group that people can join from Publik, Mastodon or any app that can follow an account.
                </span>
              </span>
              <Link
                href="/groups"
                className="flex h-[38px] shrink-0 items-center rounded-lg border border-foreground px-4 text-[14.5px] font-medium whitespace-nowrap transition-colors hover:bg-muted"
              >
                Groups
              </Link>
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
                  className={buttonVariants({ variant: "secondary" })}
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
