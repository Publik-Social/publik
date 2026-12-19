import Link from "next/link";
import { Bell, Inbox, LogIn, LogOut, Settings, SquarePen } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { logoutAction } from "@/app/actions";

/** Count badge on a header icon. */
function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground ring-2 ring-background">
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** Round icon button used across the header chrome. */
export const iconButton =
  "relative flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95";

/** The wordmark: gradient tile + name. */
export function Brand({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2 leading-none" aria-label="publik home">
      <span className="brand-mark flex size-8 items-center justify-center rounded-[10px] text-[15px] font-bold text-white shadow-sm">
        p
      </span>
      <span className={`text-[17px] font-semibold tracking-tight ${compact ? "max-sm:hidden" : ""}`}>publik</span>
    </Link>
  );
}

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
  activity = 0,
  center,
  authed = false,
}: {
  handle: string;
  /** unread direct messages (Inbox) */
  unread?: number;
  /** unread replies/mentions/boosts/likes of hers (Activity) */
  activity?: number;
  center?: React.ReactNode;
  authed?: boolean;
}) {
  return (
    <header className="app-blur-header flex h-14 items-center gap-2 border-b px-3 sm:gap-3 sm:px-5">
      <Brand compact={center != null} />
      <span className="hidden select-all rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground sm:inline">
        {handle}
      </span>
      {center && <div className="mx-auto flex">{center}</div>}
      <div className="ml-auto flex items-center sm:gap-1">
        <ThemeToggle />
        {authed ? (
          <>
            <Link
              href="/inbox"
              className={iconButton}
              aria-label={`Inbox${unread > 0 ? `, ${unread} unread` : ""}`}
              title="Inbox"
            >
              <Inbox className="size-[19px]" strokeWidth={1.9} />
              <Badge n={unread} />
            </Link>
            <Link
              href="/activity"
              className={iconButton}
              aria-label={`Activity${activity > 0 ? `, ${activity} new` : ""}`}
              title="Activity"
            >
              <Bell className="size-[19px]" strokeWidth={1.9} />
              <Badge n={activity} />
            </Link>
            <Link href="/settings" className={iconButton} aria-label="Settings" title="Settings">
              <Settings className="size-[18px]" strokeWidth={1.9} />
            </Link>
            {/* a form, never a link: production prefetches links, and a prefetched
                sign-out would log her out the moment the header appears */}
            <form action={logoutAction} className="flex">
              <button type="submit" className={iconButton} aria-label="Log out" title="Log out">
                <LogOut className="size-[18px]" strokeWidth={1.9} />
              </button>
            </form>
            <Link
              href="/compose"
              className="ml-1 flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/25 transition hover:bg-primary/90 active:scale-[0.97]"
              aria-label="New post"
            >
              <SquarePen className="size-4" strokeWidth={2} />
              <span className="hidden sm:inline">New post</span>
            </Link>
          </>
        ) : (
          <Link
            href="/login"
            className="ml-1 flex h-9 items-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-medium text-background transition hover:opacity-90 active:scale-[0.97]"
          >
            <LogIn className="size-4" strokeWidth={2} />
            Log in
          </Link>
        )}
      </div>
    </header>
  );
}
