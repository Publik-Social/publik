import { notFound, redirect } from "next/navigation";
import { ArticleEditor } from "@/components/article-editor";
import { isAuthed } from "@/lib/auth";
import { getArticle } from "@/lib/articles";
import { defaultVisibility, isPrivate } from "@/lib/privacy";

export const metadata = { title: "Write" };

/** Continue a draft, or edit a published article (saved with Update). */
export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { id } = await params;
  const article = getArticle(id);
  if (!article) notFound();
  return (
    <ArticleEditor
      key={article.id}
      initial={{
        id: article.id,
        title: article.title,
        subtitle: article.subtitle ?? "",
        html: article.content_html,
        coverId: article.cover_media_id,
        published: article.published_at != null,
        slug: article.slug,
      }}
      followersOnly={article.published_at ? article.visibility === "private" : isPrivate()}
      defaultAudience={defaultVisibility()}
    />
  );
}
