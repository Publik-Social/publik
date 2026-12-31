import Link from "next/link";
import { DraftList } from "@/components/draft-list";
import { LocalTime } from "@/components/local-time";
import { Row, Rows, Section } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { listArticleDrafts, type ArticleRow } from "@/lib/articles";
import { postTime, requestClock } from "@/lib/relative";
import { listSchedules } from "@/lib/schedule";
import { allSeries } from "@/lib/series";
import { START_NAME } from "@/lib/series-shape";

/** Drafts, then the ones with a date. Published essays are on her page. */
export function Essays() {
  const now = requestClock();
  const schedules = listSchedules();
  const series = allSeries();
  const start = series.some((s) => s.kind === "start");
  const all = listArticleDrafts();
  const drafts = all.filter((d) => !schedules.has(d.id));
  const planned = all.filter((d) => schedules.has(d.id)).sort((a, b) => schedules.get(a.id)!.publish_at.localeCompare(schedules.get(b.id)!.publish_at));
  const open = (d: ArticleRow) => (
    <Link href={`/write/${d.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
      Open<span className="sr-only"> {d.title || "Untitled"}</span>
    </Link>
  );
  return (
    <>
      <DraftList list={drafts.map((d) => ({ id: d.id, title: d.title || "Untitled", when: `Changed ${changed(d.edited_at ?? d.created_at, now)}` }))} />
      {planned.length > 0 && (
        <Section title="Planned">
          <Rows>
            {planned.map((d) => {
              const plan = schedules.get(d.id)!;
              return (
                <Row
                  key={d.id}
                  title={d.title || "Untitled"}
                  help={
                    plan.problem ? (
                      <span className="text-destructive">It didn&rsquo;t go out. Open it to see why.</span>
                    ) : (
                      <>
                        Goes out <LocalTime iso={plan.publish_at} />
                      </>
                    )
                  }
                >
                  {open(d)}
                </Row>
              );
            })}
          </Rows>
        </Section>
      )}
      <Section title="Series and subjects">
        <Rows>
          {!start && (
            <Row title={START_NAME} help="The few essays you’d give somebody new. They come first on your page.">
              <Link href="/manage/essays/series/start" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Choose
              </Link>
            </Row>
          )}
          {series.map((s) => (
            <Row key={s.id} title={<SeriesName name={s.name} covers={s.essays.flatMap((e) => e.cover ?? []).slice(0, 3)} />} help={s.essays.length ? `${s.essays.length} ${s.essays.length === 1 ? "essay" : "essays"}` : "Nothing published in it yet"}>
              <Link href={`/manage/essays/series/${s.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Edit<span className="sr-only"> {s.name}</span>
              </Link>
            </Row>
          ))}
          <Row title="New series" help="Essays that belong together, read in order or by subject.">
            <Link href="/manage/essays/series/new" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Make one
            </Link>
          </Row>
        </Rows>
      </Section>
    </>
  );
}

/** Its name in the type of her page, with the first pictures in it. */
function SeriesName({ name, covers }: { name: string; covers: string[] }) {
  return (
    <>
      {covers.length > 0 && (
        <span className="mb-2.5 flex gap-1.5">
          {covers.map((c) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={c} src={`/api/media/${c}/email?cut=square`} alt="" loading="lazy" className="h-14 w-[72px] rounded-[10px] bg-muted object-cover" />
          ))}
        </span>
      )}
      <span className="block font-serif text-[21px] leading-[1.2] font-normal tracking-[-0.015em]">{name}</span>
    </>
  );
}

/** "just now", "3 h ago", or the date when it's older than a month */
function changed(iso: string, now: number): string {
  const when = postTime(iso, now);
  return /^\d+ (min|h|d)$/.test(when) ? `${when} ago` : when;
}
