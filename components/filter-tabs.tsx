import Link from "next/link";

/** Horizontally scrolling pill chips for format filters (All / Notes / Photos …). */
export function FilterTabs({
  items,
  label = "Format filters",
}: {
  items: { href: string; label: string; active: boolean }[];
  label?: string;
}) {
  return (
    <nav aria-label={label} className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`flex h-8 shrink-0 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors ${
            item.active
              ? "bg-foreground text-background"
              : "bg-card text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
