import Link from "next/link";
import { minutes, Parts } from "@/components/series-parts";
import type { Series, SeriesEssay } from "@/lib/series";

const UNDER = "group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4";
/** as many parts as stand beside a picture without the shelf taking over the page */
const PARTS = 4;

// eslint-disable-next-line @next/next/no-img-element
const Cover = ({ id, className }: { id: string; className: string }) => <img src={`/api/media/${id}`} alt="" className={`bg-muted object-cover ${className}`} />;

/** The one to begin with: its picture as large as it goes, or without one its title. */
function Lead({ essay: e, alone }: { essay: SeriesEssay; alone: boolean }) {
  return (
    <Link href={`/a/${e.slug}`} className={`group block ${alone && e.cover ? "sm:grid sm:grid-cols-[1.62fr_1fr] sm:items-center sm:gap-9" : ""}`}>
      {e.cover && <Cover id={e.cover} className="aspect-[3/2] w-full rounded-[20px]" />}
      <span className={`block ${e.cover ? "mt-4 sm:mt-[18px]" : ""}`}>
        <span className={`block font-serif text-balance ${UNDER} ${e.cover ? "text-[30px] leading-[1.08] tracking-[-0.02em] sm:text-[40px]" : "text-[46px] leading-none tracking-[-0.03em] sm:text-[72px]"}`}>{e.title}</span>
        {e.subtitle && <span className={`mt-2 block font-serif leading-[1.45] text-pretty text-ink-2 ${e.cover ? "text-[19px]" : "text-[20px] sm:mt-4 sm:text-[23px]"}`}>{e.subtitle}</span>}
        <span className="mt-2 block text-[14px] text-muted-foreground">{minutes(e)}</span>
      </span>
    </Link>
  );
}

/** Beside it. Beside a picture they get one as well, where they have one. */
function Second({ essay: e, first }: { essay: SeriesEssay; first: boolean }) {
  return (
    <Link href={`/a/${e.slug}`} className={`group ${e.cover ? "flex items-center gap-4 sm:block" : `block ${first ? "max-sm:border-t max-sm:pt-5" : "border-t pt-5"}`}`}>
      {e.cover && <Cover id={e.cover} className="size-[104px] shrink-0 rounded-[14px] sm:h-[172px] sm:w-full sm:rounded-(--r-media)" />}
      <span className="block min-w-0">
        <span className={`block font-serif text-[23px] leading-[1.12] tracking-[-0.018em] text-balance sm:text-[25px] ${UNDER} ${e.cover ? "sm:mt-3" : ""}`}>{e.title}</span>
        {!e.cover && e.subtitle && <span className="mt-1.5 block font-serif text-[17px] leading-[1.45] text-ink-2">{e.subtitle}</span>}
        <span className="mt-1.5 block text-[14px] text-muted-foreground">{minutes(e)}</span>
      </span>
    </Link>
  );
}

/** On her page, above the essays: where to start, then the newest series with its parts, then the others. */
export function SeriesShelf({ series }: { series: Series[] }) {
  if (series.length === 0) return null;
  const start = series.find((s) => s.kind === "start");
  const [lead, ...seconds] = start?.essays.slice(0, 3) ?? [];
  const shown = series.find((s) => s.kind === "series");
  const others = series.filter((s) => s !== start && s !== shown);
  const cover = shown?.essays.find((e) => e.cover)?.cover;
  const head = "font-serif text-[32px] leading-[1.05] tracking-[-0.022em] text-balance sm:text-[40px]";
  return (
    <section aria-label="Series and subjects" className="grid gap-11 pt-3 pb-9 sm:gap-14 sm:pt-6 sm:pb-12">
      {start && lead && (
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className={head}>{start.name}</h2>
            {start.essays.length > 3 && (
              <Link href={`/series/${start.slug}`} className="text-[14px] font-medium underline decoration-border underline-offset-4 hover:decoration-current">
                All {start.essays.length}
              </Link>
            )}
          </div>
          {start.line && <p className="mt-2 max-w-[640px] font-serif text-[18px] leading-[1.45] text-ink-2 sm:text-[19px]">{start.line}</p>}
          <div className={`mt-5 grid gap-7 ${seconds.length ? "sm:grid-cols-[1.62fr_1fr] sm:gap-9" : ""} ${lead.cover ? "" : "border-t pt-6 sm:gap-14 sm:pt-7"}`}>
            <Lead essay={lead} alone={!seconds.length} />
            {seconds.length > 0 && (
              <div className="grid content-start gap-[22px] sm:gap-7">
                {seconds.map((e, i) => (
                  <Second key={e.id} essay={e} first={i === 0} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {shown && (
        <div className={`grid gap-4 border-t pt-8 sm:gap-9 sm:pt-10 ${cover ? "sm:grid-cols-[1fr_1.62fr]" : "sm:grid-cols-[1fr_1.4fr]"}`}>
          {cover && (
            <Link href={`/series/${shown.slug}`} tabIndex={-1} aria-hidden className="relative block min-h-[220px] sm:min-h-[330px]">
              <Cover id={cover} className="absolute inset-0 size-full rounded-[20px]" />
            </Link>
          )}
          <div className={cover ? "" : "contents"}>
            <div>
              <h2 className={head}>
                <Link href={`/series/${shown.slug}`} className="hover:underline hover:decoration-1 hover:underline-offset-4">
                  {shown.name}
                </Link>
              </h2>
              {shown.line && <p className="mt-2 font-serif text-[18px] leading-[1.45] text-pretty text-ink-2 sm:text-[19px]">{shown.line}</p>}
            </div>
            <div className={cover ? "mt-1.5" : "sm:-mt-5"}>
              <Parts series={shown} max={PARTS} />
              {shown.essays.length > PARTS && (
                <Link href={`/series/${shown.slug}`} className="mt-2 inline-block text-[14px] font-medium underline decoration-border underline-offset-4 hover:decoration-current">
                  All {shown.essays.length} parts
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
      {others.length > 0 && (
        <ul className="grid gap-x-9 gap-y-6 border-t pt-7 sm:grid-cols-3">
          {others.map((s) => {
            const picture = s.essays.find((e) => e.cover)?.cover;
            return (
              <li key={s.id}>
                <Link href={`/series/${s.slug}`} className="group flex items-center gap-4">
                  {picture && <Cover id={picture} className="size-[72px] shrink-0 rounded-xl" />}
                  <span className="block min-w-0">
                    <span className={`block font-serif text-[22px] leading-[1.15] tracking-[-0.015em] text-balance ${UNDER}`}>{s.name}</span>
                    <span className="mt-1 block text-[14px] text-muted-foreground">{s.essays.length === 1 ? "1 essay" : `${s.essays.length} essays`}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
