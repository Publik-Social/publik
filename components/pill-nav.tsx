"use client";

import { useLiveCounts } from "@/components/live-counts";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { ChevronDown, Inbox, LayoutGrid, Search, Settings, Users, X } from "lucide-react";
import { BellIcon, HomeIcon } from "@/components/icons";
import { InviteRow } from "@/components/invite-friend";
import { NowPlaying, usePillTrack } from "@/components/now-playing";
import { NewPostButton } from "@/components/new-post-button";
import { ThemeToggle } from "@/components/theme-toggle";

type Me = { name: string; avatarUrl: string | null };

/**
 * The phone's navigation: one rounded
 * pill floating above the home indicator instead of a five-item tab bar.
 * Three slots, always in the same place: you (opens the menu: Feed,
 * your page, People, Messages, Activity, Manage, Settings, the theme), this page's own
 * control (the Feed / your page switch on home, Follow on a profile),
 * and write. While an episode plays or waits unfinished it widens, and
 * the middle slot is that episode. A dot on your face means something new in Messages or
 * Activity. Hidden from lg up, where the header has the icons.
 *
 * On the split home the switch and the menu rows for the two panes are
 * labels for the pane radios (CSS-only panes), so they sit after the
 * radios in the DOM, like the tab bar did.
 */
export function PillNav({
  me,
  unread,
  activity,
  panes,
  context,
  write = true,
}: {
  me?: Me;
  unread: number;
  activity: number;
  panes: boolean;
  /** the page's own control, in the middle slot */
  context?: ReactNode;
  /** the write button (off on reading pages: the pill shrinks to you) */
  write?: boolean;
}) {
  const first = (me?.name ?? "").split(/\s+/)[0] || "You";

  const listening = usePillTrack() != null;

  const middle = listening ? (
    <NowPlaying />
  ) : panes ? (
    <span className="flex items-center rounded-[13px] bg-muted p-[3px] text-[14px] font-medium">
      <label htmlFor="pane-following" className="pill-seg cursor-pointer rounded-[10px] px-3.5 py-[7px] text-muted-foreground transition-colors">
        Feed
      </label>
      <label htmlFor="pane-own" className="pill-seg max-w-[110px] cursor-pointer truncate rounded-[10px] px-3.5 py-[7px] text-muted-foreground transition-colors">
        {first}
      </label>
    </span>
  ) : (
    context
  );

  return (
    <>
      <nav aria-label="Main" className="pill-nav fixed inset-x-0 z-40 flex justify-center px-4 lg:hidden">
        <div className={`pill flex h-[54px] items-center gap-1.5 rounded-[21px] px-[7px] ${listening ? "w-full max-w-[420px]" : ""}`}>
          <ContentsMenu me={me} unread={unread} activity={activity} panes={panes} />
          {middle && <span className={`flex min-w-0 items-center ${listening ? "order-first flex-1" : ""}`}>{middle}</span>}
          {write && <NewPostButton pill />}
        </div>
      </nav>
    </>
  );
}

/**
 * The menu: everywhere you can go, behind your face. The same sheet opens
 * from the phone pill and from the tile at the right of the desktop header
 * (the tile ties the pill and the header together), and
 * it holds what used to clutter the profile head: Settings and the theme.
 * A bottom sheet on phones, a panel under the tile from lg up.
 */
export function ContentsMenu({
  me,
  unread: pageUnread,
  activity: pageActivity,
  panes,
  variant = "pill",
}: {
  me?: Me;
  unread: number;
  activity: number;
  panes: boolean;
  /** "pill": the round face in the phone pill; "header": face and chevron, top right on desktop */
  variant?: "pill" | "header";
}) {
  // kept current by the minute poll (components/live-counts)
  const { unread, activity } = useLiveCounts({ unread: pageUnread, activity: pageActivity });
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  const news = unread + activity;
  const row = "flex items-center gap-3.5 rounded-xl px-3 py-3 text-[16px] transition-colors hover:bg-muted lg:py-2.5 lg:text-[15px]";
  const icon = "flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-ink-2 lg:size-8";
  const label = `Menu${unread > 0 ? `, ${unread} unread messages` : ""}${activity > 0 ? `, ${activity} new in Activity` : ""}`;

  return (
    <>
      {variant === "header" ? (
        <button
          type="button"
          onClick={() => ref.current?.showModal()}
          aria-haspopup="dialog"
          aria-label={label}
          title="Menu"
          className="relative ml-1 flex h-[38px] items-center gap-1 rounded-[13px] py-1 pr-2 pl-[3px] ring-1 ring-border transition-colors hover:bg-muted active:scale-95"
        >
          <Face me={me} />
          <ChevronDown className="size-4 text-ink-2" strokeWidth={1.6} />
          {news > 0 && <span aria-hidden className="absolute top-0.5 left-6 size-2 rounded-full bg-highlight ring-2 ring-background" />}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => ref.current?.showModal()}
          aria-haspopup="dialog"
          aria-label={label}
          className="relative flex size-10 shrink-0 items-center justify-center rounded-[12px] transition active:scale-95"
        >
          <Face me={me} />
          {news > 0 && <span aria-hidden className="absolute top-0.5 right-0.5 size-2 rounded-full bg-highlight ring-2 ring-card" />}
        </button>
      )}
      <dialog
        ref={ref}
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
        className="mx-auto mt-auto mb-0 w-full max-w-full rounded-t-(--r-panel) lg:mt-[64px] lg:mr-(--gutter) lg:mb-auto lg:w-[320px] lg:rounded-(--r-panel) lg:backdrop:bg-transparent lg:backdrop:backdrop-blur-none bg-background p-0 text-foreground shadow-2xl ring-1 ring-border backdrop:bg-black/40 backdrop:backdrop-blur-sm"
      >
        <div className="px-4 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <span className="mx-auto mb-2 block h-1 w-[38px] rounded-full bg-border lg:hidden" aria-hidden />
          <div className="flex items-center justify-between px-3 pb-2">
            <h2 className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">Menu</h2>
            <span className="flex items-center gap-1">
              <ThemeToggle />
              <button type="button" onClick={close} aria-label="Close" className="flex size-[38px] items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                <X className="size-5" />
              </button>
            </span>
          </div>
          <ul className="flex flex-col">
            <li>
              {panes ? (
                <label htmlFor="pane-following" onClick={close} className={`${row} cursor-pointer`}>
                  <span className={icon}><HomeIcon className="size-[19px]" /></span> Feed
                </label>
              ) : (
                <Link href="/" className={row}>
                  <span className={icon}><HomeIcon className="size-[19px]" /></span> Feed
                </Link>
              )}
            </li>
            <li>
              {panes && variant === "pill" ? (
                <label htmlFor="pane-own" onClick={close} className={`${row} cursor-pointer`}>
                  <span className={icon}><Face me={me} small /></span> Your page
                </label>
              ) : (
                // on desktop both panes are already open: "Your page" is the profile page
                <Link href={variant === "header" ? "/profile" : "/?pane=own"} className={row}>
                  <span className={icon}><Face me={me} small /></span> Your page
                </Link>
              )}
            </li>
            <li>
              <Link href="/search" className={row}>
                <span className={icon}><Search className="size-[18px]" strokeWidth={1.5} /></span> Search
              </Link>
            </li>
            <li>
              <Link href="/people" className={row}>
                <span className={icon}><Users className="size-[18px]" strokeWidth={1.5} /></span> People
              </Link>
            </li>
            <li>
              <InviteRow className={row} iconClassName={icon} />
            </li>
            <li>
              <Link href="/inbox" className={row}>
                <span className={icon}><Inbox className="size-[19px]" strokeWidth={1.4} /></span>
                <span className="flex-1">Messages</span>
                {unread > 0 && <Count n={unread} />}
              </Link>
            </li>
            <li>
              <Link href="/activity" className={row}>
                <span className={icon}><BellIcon className="size-[19px]" /></span>
                <span className="flex-1">Activity</span>
                {activity > 0 && <Count n={activity} />}
              </Link>
            </li>
            <li>
              <Link href="/manage" className={row}>
                <span className={icon}><LayoutGrid className="size-[18px]" strokeWidth={1.5} /></span> Manage
              </Link>
            </li>
            <li>
              <Link href="/settings" className={row}>
                <span className={icon}><Settings className="size-[18px]" strokeWidth={1.5} /></span> Settings
              </Link>
            </li>
          </ul>
        </div>
      </dialog>
    </>
  );
}

function Count({ n }: { n: number }) {
  return <span className="rounded-full bg-highlight/12 px-2 py-0.5 text-[13px] font-semibold text-highlight tabular-nums">{n > 99 ? "99+" : n}</span>;
}

/** Her avatar as a soft tile (below 28px the arch can't read). */
function Face({ me, small = false }: { me?: Me; small?: boolean }) {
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
      className={`me-tile flex items-center justify-center overflow-hidden bg-muted font-semibold text-ink-2 ${small ? "size-[22px] text-[9px]" : "size-8 text-[11px]"}`}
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
