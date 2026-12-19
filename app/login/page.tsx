import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions";
import Link from "next/link";
import { config } from "@/lib/config";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await isAuthed()) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-5">
      <h1 className="text-lg font-semibold">
        publik <span className="text-sm text-muted-foreground">· {config.handle}</span>
      </h1>
      {error && <p className="border p-3 text-sm">Wrong passphrase — try again.</p>}
      {!process.env.AUTH_PASSWORD && (
        <p className="border p-3 text-xs text-muted-foreground">
          Set AUTH_PASSWORD in .env.local first — sessions cannot be issued without it.
        </p>
      )}
      <form action={loginAction} className="flex flex-col gap-3">
        <input
          type="password"
          name="password"
          placeholder="your passphrase"
          aria-label="Passphrase"
          autoComplete="current-password"
          autoFocus
          className="h-9 w-full border bg-transparent px-3 text-sm"
        />
        <button type="submit" className="h-9 border bg-foreground text-background text-sm">
          Log in
        </button>
      </form>
      <p className="text-xs">
        <Link href="/" className="text-muted-foreground underline-offset-4 hover:underline">
          ← back to the public archive
        </Link>
      </p>
    </main>
  );
}
