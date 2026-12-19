import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions";

export const metadata = { title: "Log out" };

/**
 * Visiting /logout only asks. Signing out on a GET meant any prefetch or
 * link preview of this address logged her out (production prefetches
 * every link in view), so it now takes a deliberate click.
 */
export default function LogoutPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form action={logoutAction} className="surface flex w-full max-w-sm flex-col items-center gap-4 p-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <LogOut className="size-5" />
        </span>
        <p className="text-sm font-semibold">Log out of Publik on this device?</p>
        <button
          type="submit"
          className="h-10 w-full rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          Log out
        </button>
      </form>
    </main>
  );
}
