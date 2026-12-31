import { redirect } from "next/navigation";
import { changePasswordAction, logoutAction } from "@/app/actions";
import { Message, Row, Rows, Section, rowHelp, rowTitle } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isAuthed, passwordFromEnv } from "@/lib/auth";
import { hostedBy, replyTo } from "@/lib/email/config";
import { PASSWORD_MIN } from "@/lib/setup";
import { canEmailUpdates, updateEmailTo } from "@/lib/update-email";
import { availableUpdate, REPO_URL, VERSION } from "@/lib/version";
import { UpdateEmail } from "./update-email";

export const metadata = { title: "Account" };

const PASSWORD_NOTES: Record<string, string> = {
  changed: "Password changed. Your other devices are signed out.",
  wrong: "That isn’t your current password.",
  short: `Choose a new password with at least ${PASSWORD_MIN} characters.`,
  mismatch: "The two new passwords don’t match.",
  wait: "Too many wrong tries. Wait 15 minutes to an hour, then try again.",
};

const FIELDS = [
  ["current", "Current password", "current-password"],
  ["next", "New password", "new-password"],
  ["confirm", "New password again", "new-password"],
] as const;

/** Settings > Account: signing in, her data, this device, the version. */
export default async function AccountSettingsPage({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const { password } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  const host = hostedBy();
  const update = availableUpdate();
  const note = password ? PASSWORD_NOTES[password] : undefined;
  const wrong = note != null && password !== "changed";
  return (
    <SettingsShell current="account">
      <Section title="Signing in" id="password">
        {note && (
          <div className="pt-4">
            <Message bad={wrong}>{note}</Message>
          </div>
        )}
        <Rows>
          {passwordFromEnv() ? (
            <Row title="Password" help="It’s set on your server, as AUTH_PASSWORD. Change it there." />
          ) : (
            <details open={wrong} className="group py-3.5">
              <summary className="flex min-h-8 cursor-pointer list-none items-start justify-between gap-6">
                <span>
                  <span className={rowTitle}>Password</span>
                  <span className={rowHelp}>Changing it signs you out on your other devices.</span>
                </span>
                <span className={buttonVariants({ variant: "secondary", size: "sm", className: "group-open:hidden" })}>Change</span>
              </summary>
              <form action={changePasswordAction} className="mt-4 flex max-w-[360px] flex-col gap-4">
                {FIELDS.map(([name, label, autoComplete]) => (
                  <div key={name} className="grid gap-1.5">
                    <Label htmlFor={`password-${name}`}>{label}</Label>
                    <Input id={`password-${name}`} type="password" name={name} required minLength={name === "current" ? undefined : PASSWORD_MIN} autoComplete={autoComplete} />
                  </div>
                ))}
                <Button type="submit" className="w-fit">
                  Change password
                </Button>
              </form>
            </details>
          )}
          {host && (
            <Row title="Email address" help={`Where ${host} emails you about your Publik. You change it on your account page there.`}>
              {/* a plain link: it asks the host first, which a prefetch shouldn't */}
              <a href="/settings/account/email" rel="noreferrer" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Change
              </a>
            </Row>
          )}
        </Rows>
      </Section>
      <Section title="Your data">
        <Rows>
          <Row title="Download everything" help="Your posts, photos, videos and followers in one file. Keep it as a backup, or use it to move to another Publik.">
            <a href="/api/export" download className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Download
            </a>
          </Row>
        </Rows>
      </Section>
      <Section title="This device">
        <Rows>
          <ThemeSwitch />
          <Row title="Log out" help="Your page stays up.">
            {/* a form, never a link: production prefetches links, and a prefetched
                sign-out would log her out the moment the page appears */}
            <form action={logoutAction}>
              <Button type="submit" variant="secondary" size="sm">
                Log out
              </Button>
            </form>
          </Row>
        </Rows>
      </Section>
      <section aria-label="Publik version" className="flex flex-col gap-2">
        {canEmailUpdates() && <UpdateEmail to={updateEmailTo()} suggest={replyTo() ?? ""} />}
        {update ? (
          <Message>
            {update.security ? `Publik ${update.latest} closes a security hole. Update as soon as you can.` : `A new version of Publik, ${update.latest}, is available.`} You have {update.current}.{" "}
            <a href={update.notesUrl} className="underline underline-offset-4" target="_blank" rel="noreferrer">
              What&rsquo;s new
            </a>{" "}
            ·{" "}
            <a href={`${REPO_URL}#updating`} className="underline underline-offset-4" target="_blank" rel="noreferrer">
              How to update
            </a>
          </Message>
        ) : (
          <p className="text-xs text-muted-foreground">Publik {VERSION}</p>
        )}
      </section>
    </SettingsShell>
  );
}
