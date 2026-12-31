import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { frame } from "@/components/page-frame";
import { unreadActivityCounts } from "@/lib/activity";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";

export type SideItem = { key: string; href: string; label: string; line: string; icon: LucideIcon; /** waiting for her */ count?: number };

/**
 * The frame Settings and Manage share. On a computer the pages are a list
 * at the side; on a phone the list is a page of its own (`index`) and each
 * page has its own name as title, with the arrow leading back to the list.
 */
export function SideShell({
  title,
  home,
  items,
  current,
  index = false,
  heading,
  action,
  back,
  footer,
  children,
}: {
  /** "Settings", "Manage" */
  title: string;
  /** the list's address */
  home: string;
  items: SideItem[];
  current: string;
  /** this is the list: phones show only that, computers the first page beside it */
  index?: boolean;
  /** the page's name, when it isn't the item's label ("Slow Mornings") */
  heading?: string;
  /** right of the title: "See on your page" */
  action?: ReactNode;
  /** where the arrow goes, when not to the list */
  back?: string;
  /** under the list */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const name = heading ?? items.find((i) => i.key === current)?.label ?? title;
  return (
    <main className="min-h-screen pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={getProfile()}
        unread={unreadCount()}
        activity={unreadActivityCounts().total}
        authed
        back={back ?? (index ? "/" : home)}
        folio={{ section: title }}
      />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <div className="flex items-end justify-between gap-4 border-b border-foreground pb-3">
          <h1 className="min-w-0 font-display text-[30px] leading-none tracking-[-0.022em] text-balance sm:text-[32px]">
            {index ? (
              title
            ) : heading ? (
              name
            ) : (
              <>
                <span className="lg:hidden">{name}</span>
                <span className="max-lg:hidden">{title}</span>
              </>
            )}
          </h1>
          {action && <div className={`-my-1 shrink-0 ${index ? "max-lg:hidden" : ""}`}>{action}</div>}
        </div>

        {index && (
          <nav aria-label={title} className="lg:hidden">
            <ul className="divide-y">
              {items.map(({ key, href, label, line, icon: Icon, count }) => (
                <li key={key}>
                  <Link href={href} className="flex min-h-[68px] items-center gap-3 py-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-ink-2">
                      <Icon className="size-[19px]" strokeWidth={1.5} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{line}</span>
                    </span>
                    {count ? <Waiting n={count} /> : null}
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
                  </Link>
                </li>
              ))}
            </ul>
            {footer && <div className="pt-4">{footer}</div>}
          </nav>
        )}

        <div className="pt-7 lg:grid lg:grid-cols-[170px_minmax(0,var(--measure))] lg:gap-8">
          <nav aria-label={title} className="max-lg:hidden">
            <div className="sticky top-[76px]">
              <ul className="-ml-3 flex flex-col gap-0.5">
                {items.map(({ key, href, label, count }) => (
                  <li key={key}>
                    <Link
                      href={href}
                      aria-current={key === current ? "page" : undefined}
                      className={`flex min-h-9 items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-[14.5px] leading-tight transition-colors ${
                        key === current ? "bg-tonal font-medium text-foreground" : "text-ink-2 hover:bg-tonal"
                      }`}
                    >
                      {label}
                      {count ? <Waiting n={count} /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
              {footer && <div className="pt-4">{footer}</div>}
            </div>
          </nav>
          <div className={`mx-auto flex w-full max-w-(--measure) min-w-0 flex-col gap-10 ${index ? "max-lg:hidden" : ""}`}>{children}</div>
        </div>
      </div>
    </main>
  );
}

function Waiting({ n }: { n: number }) {
  return (
    <span className="shrink-0 rounded-full bg-tile px-2 py-0.5 text-xs font-medium text-highlight tabular-nums">
      {n}
      <span className="sr-only"> waiting for you</span>
    </span>
  );
}
