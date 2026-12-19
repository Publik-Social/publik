import Link from "next/link";

/**
 * Format filters (All / Notes / Photos …) as quiet text tabs on a hairline;
 * the active one is in ink with a plain 2px ink line resting on the hairline
 * (.tab-line in globals.css; it replaced the round-3 pencil stroke).
 */
export function FilterTabs({
  items,
  label = "Format filters",
}: {
  items: { href: string; label: string; active: boolean; count?: number }[];
  label?: string;
}) {
  return (
    <nav aria-label={label} className="no-scrollbar flex gap-[26px] overflow-x-auto max-sm:gap-[18px] border-b px-1 pt-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`tab-line relative shrink-0 pb-3 text-[13.5px] whitespace-nowrap transition-colors ${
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
