import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * The app header, shared by every surface (split home, inbox, composer —
 * see the 2026-12-19 layout unification). No directives: pure render, usable
 * from server and client parents. `center` carries the mobile pane toggle on
 * the split home; `authed` decides whether the tool links (inbox, composer)
 * or the log-in link appears — issue #6's gate in the chrome.
 */
export function AppHeader({
  handle,
  unread = 0,
  center,
  authed = false,
}: {
  handle: string;
  unread?: number;
  center?: React.ReactNode;
  authed?: boolean;
}) {
  return (
    <header className="app-blur-header flex items-center gap-3 border-b px-4 py-3">
      <Link href="/" className="font-semibold leading-none">
        publik
      </Link>
      <span className="hidden select-all text-xs text-muted-foreground sm:inline">
        {handle}
      </span>
      {center && <div className="mx-auto flex gap-1">{center}</div>}
      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
        {authed ? (
          <>
            <Link
              href="/inbox"
              className="flex h-8 items-center gap-1.5 border px-2 text-sm leading-none hover:bg-accent active:scale-[0.98] transition-transform"
              aria-label={`Inbox${unread > 0 ? `, ${unread} unread` : ""}`}
            >
              inbox
              {unread > 0 && <span className="border px-1 text-[10px] leading-4">{unread}</span>}
            </Link>
            <Link
              href="/compose"
              className="flex h-8 items-center border px-2 text-sm leading-none hover:bg-accent active:scale-[0.98] transition-transform"
              aria-label="Full composer"
            >
              ✎
            </Link>
            <Link
              href="/logout"
              className="flex h-8 items-center border px-2 text-sm leading-none text-muted-foreground hover:bg-accent active:scale-[0.98] transition-transform"
            >
              log out
            </Link>
          </>
        ) : (
          <Link
            href="/login"
            className="flex h-8 items-center border px-2 text-sm leading-none hover:bg-accent active:scale-[0.98] transition-transform"
          >
            log in
          </Link>
        )}
      </div>
    </header>
  );
}
