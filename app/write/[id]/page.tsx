import { notFound, redirect } from "next/navigation";
import { ArticleEditor } from "@/components/article-editor";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { audienceOf, countArticleDrafts, draftHtml, getArticle, isNewsletter } from "@/lib/articles";
import { emailChoice } from "@/lib/email/choice";
import { scheduleFor } from "@/lib/schedule";
import { listPicks, picksHeading, startedAsNewsletter } from "@/lib/picks";
import { thingsToPick } from "@/lib/pick-posts";
import { defaultVisibility } from "@/lib/privacy";
import { essaysForSupporters } from "@/lib/support/supporters";
import { draftHref } from "@/lib/shared-drafts";
import { hasSupportersLine } from "@/lib/supporters-line";

export const metadata = { title: "Write" };

/** Continue a draft, or edit a published article (saved with Update). */
export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { id } = await params;
  const article = getArticle(id);
  if (!article) notFound();
  const schedule = article.published_at ? null : scheduleFor(article.id);
  const supporters = essaysForSupporters();
  const items = listPicks(article.id);
  return (
    <ArticleEditor
      picks={items.length ? { heading: picksHeading(article.id), items } : null}
      newsletter={startedAsNewsletter(article.id) || isNewsletter(article)}
      choices={thingsToPick(article.id)}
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
      shared={draftHref(article.id) != null}
      schedule={schedule && { at: schedule.publish_at, email: schedule.email, problem: schedule.problem }}
    />
  );
}
