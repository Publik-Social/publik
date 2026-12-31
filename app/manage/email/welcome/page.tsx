import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { isAuthed } from "@/lib/auth";
import { listPublicArticles } from "@/lib/articles";
import { emailConnected, replyTo } from "@/lib/email/config";
import { lastTestTo } from "@/lib/email/saved-design";
import { savedWelcome } from "@/lib/email/welcome-text";
import { WelcomeForm } from "./welcome-form";

export const metadata = { title: "Welcome email" };
export const dynamic = "force-dynamic";

/** Manage > Email list > Welcome email: the first email a new reader gets. */
export default async function WelcomeEmailPage() {
  if (!(await isAuthed())) redirect("/login");
  if (!emailConnected()) redirect("/manage/email");
  const essays = listPublicArticles(500).map((a) => ({ id: a.id, title: a.title, cover: a.cover_media_id }));
  const saved = savedWelcome();
  // one that's no longer open to everyone isn't in the email, and doesn't take up a place
  const chosen = saved.essays.filter((id) => essays.some((e) => e.id === id));
  return (
    <ManageShell current="email" heading="Welcome email" back="/manage/email">
      <WelcomeForm saved={{ ...saved, essays: chosen }} essays={essays} testTo={lastTestTo() || replyTo() || ""} />
    </ManageShell>
  );
}
