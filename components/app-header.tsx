import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Inbox, LogIn } from "lucide-react";
import { BellIcon, HomeIcon, PlusIcon } from "@/components/icons";
import { config } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";

/** New-things dot on a header icon; the count lives in the aria-label. */
function Dot({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span aria-hidden className="absolute top-[9px] right-[10px] size-1.5 rounded-full bg-highlight ring-2 ring-background" />;
}

/** Quiet square-ish icon button used across the header chrome. */
export const iconButton =
  "relative flex size-[38px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground active:scale-95";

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
        <span className={`text-[13.5px] whitespace-nowrap text-muted-foreground ${compact ? "max-lg:hidden" : "max-sm:hidden"}`}>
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
 * As drawn in round 3: her name, then only Inbox, the bell and the moon.
 * New posts start in the composer on her page, settings behind "Edit
 * page", and log out sits in settings. Phones keep only her name;
 * Following, Inbox, New post, Activity and her own page live in the tab
 * bar at the bottom. `panes` marks the split home,
 * where Following and her page switch the CSS-only panes instead of
 * navigating.
 *
 * Every page uses this header (2026-12-20, shared page frame): full bleed,
 * padded by --gutter so the brand shares its left edge with the page
 * frame. `back` puts a back arrow before her name, `action` is the one
 * page action on the right (Edit, Follow); for visitors it takes the place
 * of "Log in". `children` render under the row (the reading progress line),
 * and `tabs={false}` keeps the phone tab bar off reading pages.
 */
export function AppHeader({
  handle,
  me,
  unread = 0,
  activity = 0,
  current,
  panes = false,
  authed = false,
  back,
  action,
  tabs = true,
  children,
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
  /** where the back arrow goes; no arrow when absent (home) */
  back?: string;
  /** the page's one action, at the right edge */
  action?: ReactNode;
  /** the phone tab bar (signed in); off on reading pages */
  tabs?: boolean;
  /** under the row, inside the sticky header */
  children?: ReactNode;
}) {
  return (
    <>
    <header className="app-blur-header border-b">
      <div className="flex h-[54px] items-center gap-2 px-(--gutter) sm:h-[60px] sm:gap-4">
      {back && (
        <Link
          href={back}
          aria-label="Back"
          className="-mr-1 -ml-2 flex size-[38px] shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground sm:mr-0"
        >
          <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
        </Link>
      )}
      <Brand name={me?.name} domain={domainOf(handle)} />
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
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
            <ThemeToggle className="max-lg:hidden" />
            {action && <span className="ml-1.5 flex">{action}</span>}
          </>
        ) : action ? (
          <>
            <ThemeToggle className="max-sm:hidden" />
            <span className="ml-1.5 flex">{action}</span>
          </>
        ) : (
          <>
          <ThemeToggle />
          <Link
            href="/login"
            className="ml-1 flex h-[38px] items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 active:scale-[0.97]"
          >
            <LogIn className="size-4" strokeWidth={1.6} />
            Log in
          </Link>
          </>
        )}
      </div>
      </div>
      {children}
    </header>
    {/* beside the header, never inside it: the header's backdrop-filter makes it the
        containing block for fixed children (Safari), which pinned the bar to the top */}
    {authed && tabs && <TabBar me={me} unread={unread} activity={activity} current={current} panes={panes} />}
    </>
  );
}

const tabItem =
  "tab-item relative flex w-[70px] min-w-0 cursor-pointer flex-col items-center gap-1 text-[11.5px] text-muted-foreground transition-colors";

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
      <HomeIcon className="size-[23px]" />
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
      <div className="mx-auto flex h-[78px] max-w-[600px] items-start justify-around pt-[9px]">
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
            <Inbox className="size-[23px]" strokeWidth={1.4} />
            <TabDot n={unread} />
          </span>
          Inbox
        </Link>
        <span className="flex w-[70px] justify-center">
          <Link
            href="/compose"
            aria-label="New post"
            {...on("compose")}
            className="flex h-10 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground transition active:scale-95"
          >
            <PlusIcon className="size-[23px]" strokeWidth={1.6} />
          </Link>
        </span>
        <Link
          href="/activity"
          className={tabItem}
          {...on("activity")}
          aria-label={`Activity${activity > 0 ? `, ${activity} new` : ""}`}
        >
          <span className="relative">
            <BellIcon className="size-[23px]" />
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
