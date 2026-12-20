import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { ArticleEditor } from "@/components/article-editor";
import { isAuthed } from "@/lib/auth";
import { listArticleDrafts } from "@/lib/articles";
import { defaultVisibility, isPrivate } from "@/lib/privacy";
import { relative, requestClock } from "@/lib/relative";

export const metadata = { title: "Write" };

/** A new article, with her unfinished drafts one click away. */
export default async function WritePage() {
  if (!(await isAuthed())) redirect("/login");
  const drafts = listArticleDrafts();
  const now = requestClock();
  return (
    <ArticleEditor
      initial={{ id: null, title: "", subtitle: "", html: "", coverId: null, published: false, slug: null }}
      followersOnly={isPrivate()}
      defaultAudience={defaultVisibility()}
    >
      {drafts.length > 0 && (
        <nav aria-label="Drafts" className="mx-auto max-w-[680px] px-4 pt-4 sm:px-5">
          <p className="mb-1.5 text-[12px] font-medium text-muted-foreground">Continue a draft</p>
          <ul className="flex flex-wrap gap-2">
            {drafts.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/write/${d.id}`}
                  className="flex h-8 max-w-[280px] items-center gap-1.5 rounded-lg border px-3 text-[13px] transition-colors hover:bg-muted"
                >
                  <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">{d.title || "Untitled"}</span>
                  <span className="shrink-0 text-muted-foreground">· {relative(d.edited_at ?? d.created_at, now)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </ArticleEditor>
  );
}
