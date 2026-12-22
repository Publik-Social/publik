import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, FileText } from "lucide-react";
import { ArticleEditor } from "@/components/article-editor";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { listArticleDrafts } from "@/lib/articles";
import { emailChoice } from "@/lib/email/choice";
import { listSchedules } from "@/lib/schedule";
import { LocalTime } from "@/components/local-time";
import { defaultVisibility } from "@/lib/privacy";
import { relative, requestClock } from "@/lib/relative";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Write" };

/** A new article, with her unfinished drafts one click away. */
export default async function WritePage() {
  if (!(await isAuthed())) redirect("/login");
  const drafts = listArticleDrafts();
  const schedules = listSchedules();
  const now = requestClock();
  return (
    <ArticleEditor
      handle={config.displayHandle}
      me={getProfile()}
      initial={{ id: null, title: "", subtitle: "", html: "", coverId: null, published: false, slug: null }}
      defaultAudience={defaultVisibility()}
      email={emailChoice()}
    >
      {drafts.length > 0 && (
        <nav aria-label="Drafts" className="mx-auto w-full max-w-[calc(var(--measure)+2*var(--gutter))] px-(--gutter) pt-4">
          <p className="mb-1.5 text-[13px] font-medium text-muted-foreground">Continue a draft</p>
          <ul className="flex flex-wrap gap-2">
            {drafts.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/write/${d.id}`}
                  className={buttonVariants({ variant: "secondary", size: "sm", className: "max-w-[280px]" })}
                >
                  {schedules.has(d.id) ? (
                    <CalendarClock aria-label="Scheduled" className="size-3.5 shrink-0 text-highlight" />
                  ) : (
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="truncate font-medium">{d.title || "Untitled"}</span>
                  <span className="shrink-0 text-muted-foreground">
                    ·{" "}
                    {schedules.has(d.id) ? <LocalTime iso={schedules.get(d.id)!.publish_at} /> : relative(d.edited_at ?? d.created_at, now)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </ArticleEditor>
  );
}
