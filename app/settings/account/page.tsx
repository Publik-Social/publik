import Link from "next/link";
import { redirect } from "next/navigation";
import { changePasswordAction, logoutAction } from "@/app/actions";
import { MutedList } from "@/components/muted-list";
import { SettingsShell } from "@/components/settings-shell";
import { UsageMeter } from "@/components/usage-meter";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { isAuthed, passwordFromEnv } from "@/lib/auth";
import { listMuted } from "@/lib/muted";
import { PASSWORD_MIN } from "@/lib/setup";
import { formatBytes, storageEnv, storageUsed } from "@/lib/storage";
import { availableUpdate, REPO_URL, VERSION } from "@/lib/version";

const PASSWORD_NOTES: Record<string, string> = {
  changed: "Password changed. Your other devices are signed out.",
  wrong: "That isn't your current password.",
  short: `Choose a new password with at least ${PASSWORD_MIN} characters.`,
  mismatch: "The two new passwords don't match.",
  wait: "Too many wrong tries. Wait 15 minutes, then try again.",
};

const passwordField = `${fieldClass} h-[38px] px-3`;

/** Settings > Account: storage, password, muted people, her data, groups, this device, the version. */
export default async function AccountSettingsPage({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const { password } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  const update = availableUpdate();
  const storage = storageUsed();
  const limit = storageEnv.limit;
  return (
    <SettingsShell current="account">
      <section id="storage" aria-label="Storage" className="flex flex-col gap-3">
        <UsageMeter
          label="Storage"
          used={storage.total}
          limit={limit}
          unit="used"
          format={formatBytes}
          warnAt={0.8}
          note={
            limit == null
              ? "Photos, videos and audio you upload. Your writing doesn’t count."
              : storage.total >= limit
                ? "You can still write, but new uploads won’t upload. Nothing is deleted."
                : storage.total >= limit * 0.8
                  ? "Getting full. When it is, you can still write, but new uploads won’t upload. Nothing is deleted."
                  : "Photos, videos and audio count, your writing doesn’t."
          }
          action={
            limit != null && storageEnv.moreUrl ? (
              <a href={storageEnv.moreUrl} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Add more
              </a>
            ) : undefined
          }
        />
        {storage.total > 0 && (
          <dl className="px-1 text-[13px]">
            {[
              ["Photos", storage.photos] as const,
              ...(storage.originals > 0 ? [["Print-quality originals", storage.originals] as const] : []),
              ["Videos", storage.videos] as const,
              ...(storage.audio > 0 ? [["Podcast episodes", storage.audio] as const] : []),
            ].map(([label, bytes]) => (
              <div key={label} className="flex justify-between gap-4 py-1">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="tabular-nums">{formatBytes(bytes)}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <section id="password" className="flex flex-col gap-3" aria-label="Password">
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
              Host a group people can join from the app they already use: Publik, Mastodon and most others.
            </span>
          </span>
          <Link href="/groups" className={buttonVariants({ variant: "secondary" })}>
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
    </SettingsShell>
  );
}
