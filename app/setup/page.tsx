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
import { StartFromDownload } from "@/components/start-from-download";
import { getSetting } from "@/lib/settings";
import { canSuggest } from "@/lib/suggest";
import { HANDLE_MAX, PASSWORD_MIN, handleFromEnv, needsSetup, setupCodeRequired } from "@/lib/setup";
import { buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";

export const metadata = { title: "Set up Publik" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  name: "Add the name you want people to see.",
  handle: "Use only letters, numbers and underscores in your handle, with no spaces.",
  short: `Choose a password with at least ${PASSWORD_MIN} characters.`,
  mismatch: "The two passwords don't match.",
  code: "That setup code isn't right.",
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
  const fixedHandle = handleFromEnv();
  // the address this site will have: the environment's, else the one being used right now
  const domain = (ENV_ORIGIN ?? originFromHeaders(await headers())).replace(/^https?:\/\//, "");

  return (
    <>
      <AppHeader handle={config.displayHandle} me={getProfile()} bare folio={{ section: "Set up" }} />
    <main className="relative flex min-h-[calc(100dvh-60px)] items-center justify-center px-5 py-10">
      <div className="surface relative flex w-full max-w-sm flex-col gap-5 p-7">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-[30px] leading-tight tracking-[-0.02em]">Set up your Publik</h1>
          <p className="text-sm text-muted-foreground">
            This takes a minute. You can change your name, photo and bio later in Settings.
          </p>
        </div>

        {imported && (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">
            Your download is loaded. Your old site&apos;s password was set on its server, so choose one here to finish.
          </p>
        )}

        {error && ERRORS[error] && (
          <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{ERRORS[error]}</p>
        )}

        <form action={setupAction} className="flex flex-col gap-4">
          {setupCodeRequired() && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Setup code
              <input name="code" required autoComplete="off" className={field} />
              <span className="text-xs font-normal text-muted-foreground">You got this code with your new site.</span>
            </label>
          )}

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Your name
            <input
              name="name"
              required
              maxLength={NAME_MAX}
              defaultValue={name ?? getSetting("profile_name") ?? ""}
              placeholder="Your name"
              autoComplete="name"
              autoFocus
              className={field}
            />
            <span className="text-xs font-normal text-muted-foreground">Shown with your posts and at the top of your page.</span>
          </label>

          {fixedHandle ? (
            <p className="text-sm">
              Your address is <span className="font-medium">@{fixedHandle}@{domain}</span>
            </p>
          ) : (
            <HandleField domain={domain} defaultValue={handle ?? getSetting(HANDLE_KEY) ?? ""} max={HANDLE_MAX} className={field} />
          )}

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Password
            <input name="password" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className={field} />
            <span className="text-xs font-normal text-muted-foreground">At least {PASSWORD_MIN} characters.</span>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Password again
            <input name="confirm" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className={field} />
          </label>

          {canSuggest() && (
            <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium">
              <input type="checkbox" name="suggest" value="1" className="mt-0.5 size-4 shrink-0 accent-[var(--action)]" />
              <span>
                Suggest me to other people on Publik
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  Your address goes in the &ldquo;People on Publik&rdquo; starter pack on publik.social, so others can find and follow you. You can change this any time.
                </span>
              </span>
            </label>
          )}

          <button
            type="submit"
            className={buttonVariants({ size: "lg" })}
          >
            Create my Publik
          </button>
        </form>

        {!imported && <StartFromDownload codeRequired={setupCodeRequired()} />}
      </div>
    </main>
    </>
  );
}
