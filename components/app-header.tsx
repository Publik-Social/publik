import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Inbox, Search } from "lucide-react";
import { BellIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { ContentsMenu, PillNav } from "@/components/pill-nav";
import { CountLink, LiveCounts } from "@/components/live-counts";

/** Quiet square-ish icon button used across the header chrome. */
export const iconButton =
  "relative flex size-[38px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground active:scale-95";

/** "example.com" from "@lea@example.com" */
export function domainOf(handle: string): string {
  return handle.split("@").filter(Boolean).pop() ?? handle;
}

/**
 * The wordmark: "Publik" set like the publik.social page (Newsreader 400,
 * tight tracking), the same on every Publik, hosted or self-hosted. The person's name is already set large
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
 * The app header, shared by every surface (split home, inbox, composer). No directives: pure render, usable
 * from server and client parents. `authed` decides whether the tool links
 * or the log-in link appears in the chrome.
 *
 * Her name, then only Inbox, the bell and the moon.
 * New posts start in the composer on her page, settings behind "Edit
 * page", and log out sits in settings. Phones keep only her name;
 * Feed, Inbox, New post, Activity and her own page live in the tab
 * bar at the bottom. `panes` marks the split home,
 * where Feed and her page switch the CSS-only panes instead of
 * navigating.
 *
 * Every page uses this header: full bleed,
 * padded by --gutter so the brand shares its left edge with the page
 * frame. `back` puts a back arrow before her name, `action` is the one
 * page action on the right (Edit, Follow); for visitors it takes the place
 * of "Log in". `children` render under the row (the reading progress line).
 * On phones the navigation is the floating pill (components/pill-nav); `tabs={false}` drops its
 * write button on reading pages.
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
  backPhone,
  action,
  tabs = true,
  folio,
  dim = false,
  bare = false,
  search = false,
  pill,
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
  /** where it goes on a phone, when that page shows as a screen of its own there (a conversation) */
  backPhone?: string;
  /** the page's one action, at the right edge */
  action?: ReactNode;
  /** the write button in the phone pill (signed in); off on reading pages, where the pill is just you */
  tabs?: boolean;
  /** where you are, after the wordmark (the running head) */
  folio?: Folio;
  /** focus mode (the editor): everything but the folio and the action steps back */
  dim?: boolean;
  /** sign-in, setup, log out: the wordmark and folio, only the moon on the right */
  bare?: boolean;
  /** for visitors: a way to search her public posts */
  search?: boolean;
  /** the page's own control in the middle of the phone pill (Follow on a profile) */
  pill?: ReactNode;
  /** under the row, inside the sticky header */
  children?: ReactNode;
}) {
  return (
    <>
    <header className="app-blur-header border-b" {...(dim ? { "data-dim": "" } : {})}>
      <div className="running-head flex h-[54px] items-center gap-2 px-(--gutter) sm:h-[60px] sm:gap-4">
      {back && backPhone && (
        <Link
          href={backPhone}
          aria-label="Back"
          className="-mr-1 -ml-2 flex size-[38px] shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground md:hidden"
        >
          <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
        </Link>
      )}
      {back && (
        <Link
          href={back}
          aria-label="Back"
          className={`${backPhone ? "max-md:hidden" : ""} -mr-1 -ml-2 flex size-[38px] shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground sm:mr-0`}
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
            <Link href="/search" aria-label="Search" className={`${iconButton} max-lg:hidden`}>
              <Search className="size-[19px]" strokeWidth={1.4} />
            </Link>
            <CountLink
              href="/inbox"
              label="Inbox"
              noun="unread"
              which="unread"
              initial={{ unread, activity }}
              className={`${iconButton} max-lg:hidden`}
            >
              <Inbox className="size-[19px]" strokeWidth={1.4} />
            </CountLink>
            <CountLink
              href="/activity"
              label="Activity"
              noun="new"
              which="activity"
              initial={{ unread, activity }}
              className={`${iconButton} max-lg:hidden`}
            >
              <BellIcon className="size-[20px]" />
            </CountLink>
            {action && <span className="head-action ml-1.5 flex">{action}</span>}
            {/* her tile: the same menu as the phone pill (Settings and the theme live there) */}
            <span className="max-lg:hidden">
              <ContentsMenu variant="header" me={me} unread={unread} activity={activity} panes={panes} />
            </span>
          </>
        ) : action ? (
          <>
            <ThemeToggle className="max-sm:hidden" />
            <span className="ml-1.5 flex">{action}</span>
          </>
        ) : (
          <>
          {search && (
            <Link href="/search" aria-label="Search" className={iconButton}>
              <Search className="size-[19px]" strokeWidth={1.4} />
            </Link>
          )}
          <ThemeToggle />
          {/* quiet: only she can use it, and Follow is what visitors came for */}
          <Link
            href="/login"
            className="ml-1 flex h-[38px] items-center rounded-lg px-2 text-[14.5px] font-medium text-ink-2 transition-colors hover:bg-muted hover:text-foreground"
          >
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
    {authed && !bare && <LiveCounts />}
    {authed && !dim && !bare && current !== "compose" && (
      <PillNav me={me} unread={unread} activity={activity} panes={panes} context={pill} write={tabs} />
    )}
    </>
  );
}
