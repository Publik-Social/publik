import { AppHeader } from "@/components/app-header";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { needsSetup } from "@/lib/setup";
import { safeNext } from "@/lib/auth";

// never prerender: at build time there is no password yet, which would bake
// the redirect to /setup into the page
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; imported?: string; next?: string }>;
}) {
  if (needsSetup()) redirect("/setup");
  const { error, imported, next: nextParam } = await searchParams;
  const next = safeNext(nextParam);
  if (await isAuthed()) redirect(next ?? "/");

  return (
    <>
      <AppHeader handle={config.displayHandle} me={getProfile()} bare folio={{ section: "Sign in" }} />
    <main className="relative flex min-h-[calc(100dvh-60px)] items-center justify-center overflow-hidden px-5">
      <div className="surface relative flex w-full max-w-sm flex-col gap-5 p-7">
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="font-display text-[34px] leading-none tracking-[-0.022em]">{getProfile().name}</p>
          <div>
            <h1 className="text-[15px] font-medium">Welcome back</h1>
            <p className="text-sm text-muted-foreground">Sign in as @{config.handle}</p>
          </div>
        </div>
        {imported && (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">Your download is loaded. Sign in with the password from your old Publik.</p>
        )}
        {error && (
          <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            {error === "wait" ? "Too many wrong tries. Wait 15 minutes, then try again." : "Wrong password. Try again."}
          </p>
        )}
        <form action={loginAction} className="flex flex-col gap-3">
          {next && <input type="hidden" name="next" value={next} />}
          <input
            type="password"
            name="password"
            placeholder="Password"
            aria-label="Password"
            autoComplete="current-password"
            autoFocus
            className="h-11 w-full rounded-lg border border-input bg-transparent px-4 text-[16px] leading-[22px] outline-none transition focus:border-ring focus:ring-3 focus:ring-ring/30 sm:text-[15px]"
          />
          <button
            type="submit"
            className="h-11 rounded-lg bg-primary text-sm font-medium text-primary-foreground transition hover:bg-primary/90 active:scale-[0.99]"
          >
            Log in
          </button>
        </form>
        <Link
          href="/"
          className="flex items-center justify-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Back to the public profile
        </Link>
      </div>
    </main>
    </>
  );
}
