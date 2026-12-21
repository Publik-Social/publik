import Link from "next/link";
import { NewPostButton } from "@/components/new-post-button";
import type { ReactNode } from "react";
import { ArrowLeft, Inbox, LogIn } from "lucide-react";
import { BellIcon, HomeIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { HeaderSettle } from "@/components/header-settle";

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
 * The wordmark: "Publik" set like the publik.social page (Newsreader 400,
 * tight tracking), the same on every Publik, hosted or self-hosted (Anna,
 * 2026-12-20, replacing the arch). The person's name is already set large
 * in the profile right below, so it stays in the link's accessible name.
 * Nudged 4px down so the cap height, not the line box, centres on the
 * header buttons.
 */
export function Brand({
  href = "/",
  name = "",
}: {
  href?: string;
  name?: string;
  /** kept for callers; the mark no longer shows the domain */
  domain?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className="-m-2 flex items-center p-2"
      aria-label={name ? `${name}, home` : "Home"}
      title={name || undefined}
    >
      <span
        aria-hidden
        className="translate-y-[4px] font-serif text-[30px] leading-none tracking-[-0.02em] text-foreground"
        style={{ fontVariationSettings: '"opsz" 36' }}
      >
        Publik
      </span>
    </Link>
  );
}

export type TabKey = "feed" | "inbox" | "compose" | "activity" | "me";

/**
 * The running head's folio: where you are, in Geist Mono caps after a short
 * rule, like a magazine page's running head ("PEOPLE / mira@writing.exchange",
 * "NOTE · 21 DEC", "MONDAY 21 DECEMBER"). `detail` is the dimmer part after
 * the section and drops on phones.
 */
export type Folio = { section: ReactNode; detail?: ReactNode };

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
  folio,
  dim = false,
  bare = false,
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
  /** where you are, after the wordmark (the running head) */
  folio?: Folio;
  /** focus mode (the editor): everything but the folio and the action steps back */
  dim?: boolean;
  /** sign-in, setup, log out: the wordmark and folio, only the moon on the right */
  bare?: boolean;
  /** under the row, inside the sticky header */
  children?: ReactNode;
}) {
  return (
    <>
    <header className="app-blur-header border-b" {...(dim ? { "data-dim": "" } : {})}>
      <HeaderSettle />
      <div className="running-head flex h-[54px] items-center gap-2 px-(--gutter) sm:h-[60px] sm:gap-4">
      {back && (
        <Link
          href={back}
          aria-label="Back"
          className="-mr-1 -ml-2 flex size-[38px] shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground sm:mr-0"
        >
          <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
        </Link>
      )}
      <span className="head-chrome flex shrink-0"><Brand name={me?.name} domain={domainOf(handle)} /></span>
      {folio && (
        <p className="folio flex min-w-0 items-center gap-2 font-mono text-[11px] font-medium tracking-[0.06em] uppercase tabular-nums sm:gap-4">
          <span aria-hidden className="h-[18px] w-px shrink-0 bg-border" />
          <span className="min-w-0 truncate text-ink-2">{folio.section}</span>
          {folio.detail && (
            <span className="min-w-0 shrink-[2] truncate text-muted-foreground max-sm:hidden">
              <span aria-hidden className="mr-2 sm:mr-3">/</span>
              {folio.detail}
            </span>
          )}
        </p>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        {bare ? (
          <ThemeToggle />
        ) : authed ? (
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
            {action && <span className="head-action ml-1.5 flex">{action}</span>}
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
  const first = (me?.name ?? "").split(/\s+/)[0];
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
          <NewPostButton current={current === "compose"} />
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
  const name = me?.name ?? "";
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
