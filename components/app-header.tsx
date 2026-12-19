import Link from "next/link";
import { Inbox, LogIn, LogOut, Settings, SquarePen } from "lucide-react";
import { BellIcon, HomeIcon, PlusIcon } from "@/components/icons";
import { config } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { logoutAction } from "@/app/actions";

/** New-things dot on a header icon; the count lives in the aria-label. */
function Dot({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span aria-hidden className="absolute top-2 right-2 size-1.5 rounded-full bg-highlight ring-2 ring-background" />;
}

/** Quiet square-ish icon button used across the header chrome. */
export const iconButton =
  "relative flex size-9 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground active:scale-95";

/** "loverus.se" from "@anna@loverus.se" */
export function domainOf(handle: string): string {
  return handle.split("@").filter(Boolean).pop() ?? handle;
}

/**
 * The wordmark is the person (design round 3): her name in the display
 * face, the domain beside it as a quiet second line. No logo tile.
 */
export function Brand({
  href = "/",
  name = config.actorName,
  domain,
  compact = false,
}: {
  href?: string;
  name?: string;
  domain?: string;
  compact?: boolean;
}) {
  return (
    <Link href={href} className="flex min-w-0 items-baseline gap-2.5 leading-none" aria-label={`${name}, home`}>
      <span className="truncate font-display text-[23px] tracking-[-0.022em] whitespace-nowrap sm:text-[26px]">{name}</span>
      {domain && (
        <span className={`text-[12.5px] whitespace-nowrap text-muted-foreground ${compact ? "max-lg:hidden" : "max-sm:hidden"}`}>
          {domain}
        </span>
      )}
    </Link>
  );
}

export type TabKey = "feed" | "inbox" | "compose" | "activity" | "me";

/** What the header and tab bar need to know about her. */
export type Me = { name: string; avatarUrl: string | null };

/**
 * The app header, shared by every surface (split home, inbox, composer —
 * see the 2026-12-19 layout unification). No directives: pure render, usable
 * from server and client parents. `authed` decides whether the tool links
 * or the log-in link appears — issue #6's gate in the chrome.
 *
 * Phones (design round 3): the header keeps only her name, the moon,
 * settings and log out; Following, Inbox, New post, Activity and her own
 * page move to the tab bar at the bottom. `panes` marks the split home,
 * where Following and her page switch the CSS-only panes instead of
 * navigating.
 */
export function AppHeader({
  handle,
  me,
  unread = 0,
  activity = 0,
  current,
  panes = false,
  authed = false,
}: {
  handle: string;
  /** her name (the wordmark) and avatar (the tab bar) */
  me?: Me;
  /** unread direct messages (Inbox) */
  unread?: number;
  /** unread replies/mentions/boosts/likes of hers (Activity) */
  activity?: number;
  /** the tab bar item for this page */
  current?: TabKey;
  panes?: boolean;
  authed?: boolean;
}) {
  return (
    <header className="app-blur-header flex h-[60px] items-center gap-2 border-b px-4 sm:gap-3 sm:px-7">
      <Brand name={me?.name} domain={domainOf(handle)} />
      <div className="ml-auto flex items-center sm:gap-1">
        <ThemeToggle />
        {authed ? (
          <>
            <Link
              href="/inbox"
              className={`${iconButton} max-lg:hidden`}
              aria-label={`Inbox${unread > 0 ? `, ${unread} unread` : ""}`}
              title="Inbox"
            >
              <Inbox className="size-[19px]" strokeWidth={1.4} />
              <Dot n={unread} />
            </Link>
            <Link
              href="/activity"
              className={`${iconButton} max-lg:hidden`}
              aria-label={`Activity${activity > 0 ? `, ${activity} new` : ""}`}
              title="Activity"
            >
              <BellIcon className="size-[20px]" />
              <Dot n={activity} />
            </Link>
            <Link href="/settings" className={iconButton} aria-label="Settings" title="Settings">
              <Settings className="size-[19px]" strokeWidth={1.4} />
            </Link>
            {/* a form, never a link: production prefetches links, and a prefetched
                sign-out would log her out the moment the header appears */}
            <form action={logoutAction} className="flex">
              <button type="submit" className={iconButton} aria-label="Log out" title="Log out">
                <LogOut className="size-[18px]" strokeWidth={1.4} />
              </button>
            </form>
            <Link
              href="/compose"
              className="ml-1 flex h-[38px] items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 active:scale-[0.97] max-lg:hidden"
              aria-label="New post"
            >
              <SquarePen className="size-4" strokeWidth={1.6} />
              New post
            </Link>
            <TabBar me={me} unread={unread} activity={activity} current={current} panes={panes} />
          </>
        ) : (
          <Link
            href="/login"
            className="ml-1 flex h-[38px] items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 active:scale-[0.97]"
          >
            <LogIn className="size-4" strokeWidth={1.6} />
            Log in
          </Link>
        )}
      </div>
    </header>
  );
}

const tabItem =
  "tab-item relative flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors";

/**
 * Phone tab bar (fixed to the bottom, hidden from lg up). On the split
 * home, Following and her page are labels for the pane radios, so the
 * active one follows the radio in CSS (globals.css .tab-item); elsewhere
 * they are links and `current` marks the page.
 */
function TabBar({
  me,
  unread,
  activity,
  current,
  panes,
}: {
  me?: Me;
  unread: number;
  activity: number;
  current?: TabKey;
  panes: boolean;
}) {
  const on = (k: TabKey) => (current === k ? { "aria-current": "page" as const, "data-on": "" } : {});
  const first = (me?.name ?? config.actorName).split(/\s+/)[0];
  const feed = (
    <>
      <HomeIcon className="size-[22px]" />
      Following
    </>
  );
  const mine = (
    <>
      <MeTile me={me} />
      <span className="max-w-full truncate px-1">{first}</span>
    </>
  );
  return (
    <nav aria-label="Main" className="tabbar fixed inset-x-0 bottom-0 z-40 border-t lg:hidden">
      <div className="mx-auto flex h-16 max-w-[600px] items-stretch px-2">
        {panes ? (
          <label htmlFor="pane-following" className={tabItem}>
            {feed}
          </label>
        ) : (
          <Link href="/" className={tabItem} {...on("feed")}>
            {feed}
          </Link>
        )}
        <Link href="/inbox" className={tabItem} {...on("inbox")} aria-label={`Inbox${unread > 0 ? `, ${unread} unread` : ""}`}>
          <span className="relative">
            <Inbox className="size-[22px]" strokeWidth={1.4} />
            <TabDot n={unread} />
          </span>
          Inbox
        </Link>
        <span className="flex flex-1 items-center justify-center">
          <Link
            href="/compose"
            aria-label="New post"
            {...on("compose")}
            className="flex size-11 items-center justify-center rounded-lg bg-primary text-primary-foreground transition active:scale-95"
          >
            <PlusIcon className="size-[22px]" strokeWidth={1.6} />
          </Link>
        </span>
        <Link
          href="/activity"
          className={tabItem}
          {...on("activity")}
          aria-label={`Activity${activity > 0 ? `, ${activity} new` : ""}`}
        >
          <span className="relative">
            <BellIcon className="size-[22px]" />
            <TabDot n={activity} />
          </span>
          Activity
        </Link>
        {panes ? (
          <label htmlFor="pane-own" className={tabItem}>
            {mine}
          </label>
        ) : (
          <Link href="/?pane=own" className={tabItem} {...on("me")}>
            {mine}
          </Link>
        )}
      </div>
    </nav>
  );
}

function TabDot({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span aria-hidden className="absolute -top-0.5 -right-1 size-1.5 rounded-full bg-highlight ring-2 ring-background" />;
}

/** Her avatar at tab-bar size: below 28px the arch can't read, so a soft tile. */
function MeTile({ me }: { me?: Me }) {
  const name = me?.name ?? config.actorName;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      className="me-tile flex size-[23px] items-center justify-center overflow-hidden bg-muted text-[9px] font-semibold text-ink-2"
      style={{ borderRadius: "var(--av-r-xs)" }}
    >
      {me?.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={me.avatarUrl} alt="" className="size-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}
