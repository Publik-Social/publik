import Link from "next/link";

/**
 * Format filters (All / Notes / Photos …) as quiet text tabs on a hairline;
 * the active one is underlined with a hand-drawn pencil mark in the accent
 * (design round 3, .pencil-tab in globals.css).
 */
export function FilterTabs({
  items,
  label = "Format filters",
}: {
  items: { href: string; label: string; active: boolean; count?: number }[];
  label?: string;
}) {
  return (
    <nav aria-label={label} className="no-scrollbar flex gap-[26px] overflow-x-auto max-sm:gap-[18px] border-b px-1 pt-2 pb-[3px]">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`pencil-tab relative shrink-0 pb-3 text-[13.5px] whitespace-nowrap transition-colors ${
            item.active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {item.label}
          {item.count != null && <sup className="ml-0.5 text-[9.5px] tabular-nums">{item.count}</sup>}
        </Link>
      ))}
    </nav>
  );
}
