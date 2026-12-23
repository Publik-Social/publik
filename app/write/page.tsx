import { redirect } from "next/navigation";
import { ArticleEditor } from "@/components/article-editor";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isAuthed } from "@/lib/auth";
import { countArticleDrafts } from "@/lib/articles";
import { emailChoice } from "@/lib/email/choice";
import { defaultVisibility } from "@/lib/privacy";
import { supportMode, supportReady } from "@/lib/support/config";

export const metadata = { title: "Write" };

/** A new article, with her drafts one click away, in Manage > Essays. */
export default async function WritePage() {
  if (!(await isAuthed())) redirect("/login");
  return (
    <ArticleEditor
      handle={config.displayHandle}
      me={getProfile()}
      initial={{ id: null, title: "", subtitle: "", html: "", coverId: null, published: false, slug: null }}
      defaultAudience={defaultVisibility()}
      email={emailChoice()}
      drafts={countArticleDrafts()}
      supporters={supportReady() ? supportMode() : null}
    />
  );
}
