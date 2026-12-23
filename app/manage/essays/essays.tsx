import Link from "next/link";
import { DraftList } from "@/components/draft-list";
import { LocalTime } from "@/components/local-time";
import { Row, Rows, Section } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { listArticleDrafts, type ArticleRow } from "@/lib/articles";
import { postTime, requestClock } from "@/lib/relative";
import { listSchedules } from "@/lib/schedule";

/** Drafts, then the ones with a date. Published essays are on her page. */
export function Essays() {
  const now = requestClock();
  const schedules = listSchedules();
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
    </>
  );
}

/** "just now", "3 h ago", or the date when it's older than a month */
function changed(iso: string, now: number): string {
  const when = postTime(iso, now);
  return /^\d+ (min|h|d)$/.test(when) ? `${when} ago` : when;
}
