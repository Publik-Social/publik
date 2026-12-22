import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { Empty, Row, Rows, Section } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { listArticleDrafts, type ArticleRow } from "@/lib/articles";
import { relative, requestClock } from "@/lib/relative";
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
      <Section title="Drafts">
        {drafts.length === 0 ? (
          <Empty>
            No drafts.{" "}
            <Link href="/write" className="font-medium text-highlight hover:underline">
              Write an essay
            </Link>
          </Empty>
        ) : (
          <Rows>
            {drafts.map((d) => (
              <Row key={d.id} title={d.title || "Untitled"} help={`Changed ${ago(relative(d.edited_at ?? d.created_at, now))}`}>
                {open(d)}
              </Row>
            ))}
          </Rows>
        )}
      </Section>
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

const ago = (when: string) => (when === "just now" ? when : `${when} ago`);
