import type { GroupPost } from "@/lib/groups";

/** A stable warm hue per group (ochre to rose), so tiles sit with people's avatars. */
function warmHue(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return 15 + (h % 75);
}

/** A group's picture until groups get uploads: its first letter on a warm tile. */
export function GroupMark({ name, size = 48 }: { name: string; size?: number }) {
  const letter = (name.trim()[0] ?? "?").toUpperCase();
  const hue = warmHue(name);
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.46),
        background: `linear-gradient(160deg, oklch(0.93 0.035 ${hue}), oklch(0.86 0.05 ${(hue + 30) % 360}))`,
        color: `oklch(0.36 0.07 ${hue})`,
      }}
      className="flex shrink-0 items-center justify-center rounded-(--r-media) font-display"
    >
      {letter}
    </span>
  );
}

/** A group's cover: its name set large and cropped, like a magazine's. The name is said again below it. */
export function GroupCover({ name, note, cover }: { name: string; note?: string; cover?: string | null }) {
  if (cover) {
    // a picture is shown as it is; the page says the date below it
    return (
      <div className="relative h-[150px] overflow-hidden rounded-(--r-media) bg-warm sm:h-[200px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover} alt="" className="size-full object-cover" />
      </div>
    );
  }
  return (
    <div aria-hidden className="relative h-[118px] overflow-hidden rounded-(--r-media) bg-warm sm:h-[150px]">
      {note && <span className="absolute top-3 right-3.5 font-mono text-[10.5px] tracking-[0.08em] text-muted-foreground uppercase">{note}</span>}
      <span className="absolute -bottom-[0.27em] -left-[0.05em] font-display text-[132px] leading-none tracking-[-0.04em] whitespace-nowrap text-foreground/12 italic sm:text-[170px]">
        {name}
      </span>
    </div>
  );
}

/** "Ines and Johan replied", "Ines, Johan and 3 others replied": who, not how many. */
export function repliedBy(replies: GroupPost[]): string {
  const names: string[] = [];
  for (const r of replies) {
    const n = (r.actor_name || r.actor_handle || "Someone").split(" ")[0];
    if (!names.includes(n)) names.push(n);
  }
  return repliedByNames(names);
}

export function repliedByNames(names: string[]): string {
  if (names.length === 1) return `${names[0]} replied`;
  if (names.length === 2) return `${names[0]} and ${names[1]} replied`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} replied`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others replied`;
}
