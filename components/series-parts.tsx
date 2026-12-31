import Link from "next/link";
import type { Series, SeriesEssay } from "@/lib/series";

export const minutes = (e: SeriesEssay) => (e.paid ? "For supporters" : `${e.minutes} min`);
const month = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** What's in it, like the contents of a book: a series with its numbers, the rest with a picture each. */
export function Parts({ series: s, max = Infinity }: { series: Series; max?: number }) {
  const numbered = s.kind === "series";
  return (
    <ol className="divide-y">
      {s.essays.slice(0, max).map((e, i) => (
        <li key={e.id}>
          <Link href={`/a/${e.slug}`} className="group flex items-baseline gap-4 py-[18px] sm:gap-6 sm:py-[22px]">
            {numbered && <span className="w-5 shrink-0 font-serif text-[24px] leading-none text-highlight tabular-nums sm:w-8 sm:text-[34px]">{i + 1}</span>}
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-[23px] leading-[1.15] tracking-[-0.015em] text-balance group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 sm:text-[28px]">{e.title}</span>
              {e.subtitle && <span className="mt-1 block font-serif text-[16.5px] leading-[1.45] text-pretty text-ink-2 sm:text-[18px]">{e.subtitle}</span>}
              <span className={`mt-1 block text-[14px] text-muted-foreground ${numbered ? "sm:hidden" : ""}`}>{numbered ? minutes(e) : `${month(e.published_at)}, ${e.paid ? "for supporters" : minutes(e)}`}</span>
            </span>
            {numbered ? (
              <span className="shrink-0 text-[14px] text-muted-foreground max-sm:hidden">{minutes(e)}</span>
            ) : (
              e.cover && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/media/${e.cover}`} alt="" loading="lazy" className="size-[84px] shrink-0 self-center rounded-xl bg-muted object-cover sm:size-[104px]" />
              )
            )}
          </Link>
        </li>
      ))}
    </ol>
  );
}
