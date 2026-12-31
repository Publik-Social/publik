import { redirect } from "next/navigation";
import { ArticleEditor } from "@/components/article-editor";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { countArticleDrafts } from "@/lib/articles";
import { emailChoice } from "@/lib/email/choice";
import { thingsToPick } from "@/lib/pick-posts";
import { defaultVisibility } from "@/lib/privacy";
import { essaysForSupporters } from "@/lib/support/supporters";

export const metadata = { title: "Write" };

/** A new article, or with ?newsletter something put together from posts and links, with her drafts one click away, in Manage > Essays. */
export default async function WritePage({ searchParams }: { searchParams: Promise<{ newsletter?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  return (
    <ArticleEditor
      newsletter={(await searchParams).newsletter != null}
      choices={thingsToPick(null)}
      handle={config.displayHandle}
      me={getProfile()}
      initial={{ id: null, title: "", subtitle: "", html: "", coverId: null, published: false, slug: null }}
      defaultAudience={defaultVisibility()}
      email={emailChoice()}
      drafts={countArticleDrafts()}
      supporters={essaysForSupporters()}
    />
  );
}
