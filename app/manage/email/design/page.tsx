import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { isAuthed } from "@/lib/auth";
import { COMMUNITY_PAGE, hasCommunity } from "@/lib/community";
import { emailConnected, replyTo } from "@/lib/email/config";
import { STARTER_HTML } from "@/lib/email/design";
import { lastTestTo, ownHtml, savedDesign } from "@/lib/email/saved-design";
import { DesignForm } from "./design-form";

export const metadata = { title: "Email design" };
export const dynamic = "force-dynamic";

/** Manage > Email list > Design: how her essays look in the inbox. */
export default async function EmailDesignPage() {
  if (!(await isAuthed())) redirect("/login");
  if (!emailConnected()) redirect("/manage/email");
  return (
    <ManageShell current="email" heading="Email design" back="/manage/email">
      <DesignForm saved={savedDesign()} savedHtml={ownHtml() || STARTER_HTML} testTo={lastTestTo() || replyTo() || ""} creatorPage={hasCommunity() ? null : COMMUNITY_PAGE} />
    </ManageShell>
  );
}
