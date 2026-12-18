import Link from "next/link";
import { Button } from "@/components/ui/button";
import { config } from "@/lib/config";

const LINKS = [
  { href: "/", label: "Archive" },
  { href: "/following", label: "Following" },
  { href: "/inbox", label: "Inbox" },
];

export function SiteNav({ active, unread = 0 }: { active: string; unread?: number }) {
  return (
    <nav className="flex items-center gap-1" aria-label="Main">
      {LINKS.map((l) => (
        <Button
          key={l.href}
          asChild
          variant={active === l.href ? "secondary" : "ghost"}
          size="sm"
          className="h-8 rounded-full px-3"
        >
          <Link href={l.href}>
            {l.label}
            {l.href === "/inbox" && unread > 0 && (
              <span className="ml-1.5 inline-block min-w-4 rounded-full bg-foreground px-1 text-[10px] leading-4 text-background">
                {unread}
              </span>
            )}
          </Link>
        </Button>
      ))}
      <Button asChild variant="ghost" size="sm" className="h-8 rounded-full px-3">
        <a href="/compose">Composer</a>
      </Button>
    </nav>
  );
}

export function Masthead({ active, unread = 0 }: { active: string; unread?: number }) {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">
            <Link href="/">Publik</Link>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground select-all">{config.displayHandle}</p>
        </div>
        <div className="flex items-center gap-1">
          <SiteNav active={active} unread={unread} />
          <Button asChild size="sm" className="h-8 rounded-full px-3">
            <Link href="/compose">New post</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
