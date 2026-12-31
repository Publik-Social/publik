import { getProfile } from "@/lib/profile";
import { config } from "@/lib/config";
import { AppHeader } from "@/components/app-header";
import { redirect } from "next/navigation";
import { setupAction } from "@/app/actions";
import { ENV_ORIGIN, HANDLE_KEY } from "@/lib/config";
import { headers } from "next/headers";
import { originFromHeaders } from "@/lib/request-origin";
import { HandleField } from "@/components/handle-field";
import { NAME_MAX } from "@/lib/profile";
import { NewPassword } from "@/components/new-password";
import { helpForm } from "@/components/need-help";
import { HIDE_BOX, SetupCode } from "@/components/setup-code";
import { StartFromDownload } from "@/components/start-from-download";
import { hostedBy } from "@/lib/email/config";
import { getSetting } from "@/lib/settings";
import { canSuggest } from "@/lib/suggest";
import { HANDLE_MAX, PASSWORD_MIN, handleFromEnv, needsSetup, setupCodeRequired } from "@/lib/setup";
import { buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";

export const metadata = { title: "Set up Publik" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  name: "Add the name you want people to see.",
  handle: "Use only letters, numbers and underscores in your username, with no spaces.",
  short: `Choose a password with at least ${PASSWORD_MIN} characters.`,
  code: "That setup code isn't right. Try copying and pasting it.",
  wait: "Too many wrong tries. Wait 15 minutes to an hour, then try again.",
};

const field = `${fieldClass} h-11 px-3.5`;

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; name?: string; handle?: string; imported?: string }>;
}) {
  if (!needsSetup()) redirect("/login");
  const { error, name, handle, imported } = await searchParams;
  const host = hostedBy();
  // the address this site will have: the environment's, else the one being used right now
  const domain = (ENV_ORIGIN ?? originFromHeaders(await headers())).replace(/^https?:\/\//, "");

  const codeRequired = setupCodeRequired();
  const link = "text-foreground underline underline-offset-4";

  return (
    <>
      <AppHeader handle={config.displayHandle} me={getProfile()} bare folio={{ section: "Set up" }} />
      <main className="mx-auto flex w-full max-w-[424px] flex-col gap-6 px-5 py-10 sm:py-14">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[34px] leading-[1.1] tracking-[-0.02em]">Welcome to your Publik</h1>
          <p className="break-words text-muted-foreground">{domain}</p>
        </div>

        <div className="surface flex flex-col gap-5 p-6">
          {imported && (
            <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">
              Your download is loaded. Your old site&apos;s password was set on its server, so choose one here to finish.
            </p>
          )}

          {error && ERRORS[error] && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{ERRORS[error]}</p>
          )}

          <form action={setupAction} className="flex flex-col gap-5">
            {codeRequired && (
              <>
                <SetupCode wrong={error === "code"}>
                  {host ? (
                    <>
                      It&rsquo;s in our email &ldquo;Your Publik is ready&rdquo;. Can&rsquo;t find it? Check your spam folder, or{" "}
                      <a href={helpForm(host)} className={link}>ask us</a>.
                    </>
                  ) : (
                    <>This keeps anyone else from claiming this Publik before you do. It&rsquo;s the SETUP_CODE in its server settings. If someone installed it for you, ask them for it.</>
                  )}
                </SetupCode>
                <script dangerouslySetInnerHTML={{ __html: HIDE_BOX }} />
              </>
            )}

            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Your name
              <input
                name="name"
                required
                maxLength={NAME_MAX}
                defaultValue={name ?? getSetting("profile_name") ?? ""}
                autoComplete="name"
                autoFocus={!codeRequired}
                className={field}
              />
              <span className="text-xs font-normal text-muted-foreground">Any name you like. You can change it later.</span>
            </label>

            {!handleFromEnv() && <HandleField domain={domain} defaultValue={handle ?? getSetting(HANDLE_KEY) ?? ""} max={HANDLE_MAX} className={field} />}

            <NewPassword min={PASSWORD_MIN} />

            {canSuggest() && (
              <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium">
                <input type="checkbox" name="suggest" value="1" className="mt-0.5 size-4 shrink-0 accent-[var(--action)]" />
                <span>
                  Suggest me to other people on Publik
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    Your full username goes in the &ldquo;People on Publik&rdquo; starter pack on publik.social, so others can find and follow you. You can change this any time.
                  </span>
                </span>
              </label>
            )}

            <button type="submit" className={buttonVariants({ size: "lg" })}>
              Continue
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-3 text-[13.5px] text-muted-foreground">
          {!imported && <StartFromDownload codeRequired={codeRequired} />}
          {host && <p><a href={helpForm(host)} className={link}>Need help?</a></p>}
        </div>
      </main>
    </>
  );
}
