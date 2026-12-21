import { cleanName } from "@/components/person-row";
import type { StarterPack } from "@/lib/starter-packs";

/** "Ada, Bo, Cy and 27 others" */
function who(pack: StarterPack): string {
  const names = pack.people.map((p) => cleanName(p.name) ?? p.handle.split("@")[1]);
  if (names.length <= 3) return names.join(", ");
  const more = names.length - 3;
  return `${names.slice(0, 3).join(", ")} and ${more} ${more === 1 ? "other" : "others"}`;
}

/** A pack in a list: its title, what it's for, and a taste of who's in it. */
export function PackCard({ pack, href }: { pack: StarterPack; href: string }) {
  return (
    <a href={href} className="surface flex flex-col gap-1.5 px-5 py-4 transition-colors hover:border-foreground/40">
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-display text-[21px] leading-tight tracking-[-0.015em]">{pack.title}</span>
        <span className="shrink-0 font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase tabular-nums">
          {pack.people.length} {pack.people.length === 1 ? "person" : "people"}
        </span>
      </span>
      {pack.description && <span className="line-clamp-2 text-[14.5px] leading-snug text-ink-2">{pack.description}</span>}
      {pack.people.length > 0 && <span className="truncate text-[13.5px] text-muted-foreground">{who(pack)}</span>}
    </a>
  );
}
