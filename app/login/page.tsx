import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await isAuthed()) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5">
      <div className="surface relative flex w-full max-w-sm flex-col gap-5 p-7">
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="font-display text-[34px] leading-none tracking-[-0.022em]">{getProfile().name}</p>
          <div>
            <h1 className="text-[15px] font-medium">Welcome back</h1>
            <p className="text-sm text-muted-foreground">Sign in as @{config.handle}</p>
          </div>
        </div>
        {error && (
          <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            {error === "wait" ? "Too many wrong tries. Wait 15 minutes, then try again." : "Wrong passphrase — try again."}
          </p>
        )}
        {!process.env.AUTH_PASSWORD && (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground">
            Set AUTH_PASSWORD in .env.local first — sessions cannot be issued without it.
          </p>
        )}
        <form action={loginAction} className="flex flex-col gap-3">
          <input
            type="password"
            name="password"
            placeholder="Passphrase"
            aria-label="Passphrase"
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
  );
}
