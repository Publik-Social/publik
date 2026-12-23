import { notFound, redirect } from "next/navigation";
import { ArticleEditor } from "@/components/article-editor";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { audienceOf, countArticleDrafts, draftHtml, getArticle } from "@/lib/articles";
import { emailChoice } from "@/lib/email/choice";
import { scheduleFor } from "@/lib/schedule";
import { defaultVisibility } from "@/lib/privacy";
import { supportMode, supportReady } from "@/lib/support/config";
import { hasSupportersLine } from "@/lib/supporters-line";

export const metadata = { title: "Write" };

/** Continue a draft, or edit a published article (saved with Update). */
export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { id } = await params;
  const article = getArticle(id);
  if (!article) notFound();
  const schedule = article.published_at ? null : scheduleFor(article.id);
  const supporters = supportReady() ? supportMode() : null;
  return (
    <ArticleEditor
      handle={config.displayHandle}
      me={getProfile()}
      key={article.id}
      initial={{
        id: article.id,
        title: article.title,
        subtitle: article.subtitle ?? "",
        html: draftHtml(article),
        coverId: article.cover_media_id,
        published: article.published_at != null,
        slug: article.slug,
      }}
      defaultAudience={article.published_at ? audienceOf(article) : (schedule?.audience ?? (supporters && hasSupportersLine(article.content_html) ? "supporters" : defaultVisibility()))}
      supporters={supporters}
      email={article.published_at ? null : emailChoice()}
      drafts={article.published_at ? 0 : countArticleDrafts()}
      schedule={schedule && { at: schedule.publish_at, email: schedule.email, problem: schedule.problem }}
    />
  );
}
