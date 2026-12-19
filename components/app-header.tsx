import Link from "next/link";

/**
 * The app header, shared by every surface (split home, inbox, composer —
 * see the 2026-12-19 layout unification). No directives: pure render, usable
 * from server and client parents. `center` carries the mobile pane toggle on
 * the split home.
 */
export function AppHeader({
  handle,
  unread = 0,
  center,
}: {
  handle: string;
  unread?: number;
  center?: React.ReactNode;
}) {
  return (
    <header className="flex items-center gap-3 border-b px-4 py-3">
      <Link href="/" className="font-semibold leading-none">
        publik
      </Link>
      <span className="hidden select-all text-xs text-muted-foreground sm:inline">
        {handle}
      </span>
      {center && <div className="mx-auto flex gap-1">{center}</div>}
      <div className="ml-auto flex items-center gap-1">
        <Link
          href="/inbox"
          className="flex h-8 items-center gap-1.5 border px-2 text-sm leading-none hover:bg-accent"
          aria-label={`Inbox${unread > 0 ? `, ${unread} unread` : ""}`}
        >
          inbox
          {unread > 0 && <span className="border px-1 text-[10px] leading-4">{unread}</span>}
        </Link>
        <Link
          href="/compose"
          className="flex h-8 items-center border px-2 text-sm leading-none hover:bg-accent"
          aria-label="Full composer"
        >
          ✎
        </Link>
      </div>
    </header>
  );
}
