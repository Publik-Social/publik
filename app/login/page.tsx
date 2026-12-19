import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { config } from "@/lib/config";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await isAuthed()) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5">
      <div aria-hidden className="brand-mark pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full opacity-20 blur-3xl" />
      <div className="surface relative flex w-full max-w-sm flex-col gap-5 p-7">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="brand-mark flex size-12 items-center justify-center rounded-[14px] text-xl font-bold text-white shadow-md">
            p
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Welcome back</h1>
            <p className="text-sm text-muted-foreground">Sign in to publik as @{config.handle}</p>
          </div>
        </div>
        {error && (
          <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">Wrong passphrase — try again.</p>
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
            className="h-11 w-full rounded-xl border border-input bg-transparent px-4 text-base outline-none transition focus:border-ring focus:ring-3 focus:ring-ring/30 sm:text-sm"
          />
          <button
            type="submit"
            className="h-11 rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/25 transition hover:bg-primary/90 active:scale-[0.99]"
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
