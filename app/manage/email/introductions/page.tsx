import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { isAuthed } from "@/lib/auth";
import { emailConnected, siteOrigin } from "@/lib/email/config";
import { allIntroductions, introductionsOn } from "@/lib/introductions";
import { Introductions } from "./introductions";

export const metadata = { title: "Introductions" };
export const dynamic = "force-dynamic";

/** Manage > Email list > Introductions: whether readers can introduce her, and what they wrote. */
export default async function IntroductionsPage() {
  if (!(await isAuthed())) redirect("/login");
  if (!emailConnected()) redirect("/manage/email");
  return (
    <ManageShell current="email" heading="Introductions" back="/manage/email">
      <Introductions on={introductionsOn()} all={allIntroductions()} link={`${siteOrigin()}/introduce`} />
    </ManageShell>
  );
}
