import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { isAuthed } from "@/lib/auth";
import { emailConnected } from "@/lib/email/config";
import { countReaders } from "@/lib/email/readers";
import { leftThisMonth } from "@/lib/email/usage";
import { BringList } from "./bring-list";

export const metadata = { title: "Import readers" };
export const dynamic = "force-dynamic";

/** Manage > Essays by email > Import readers: a list from Substack or another newsletter service. */
export default async function ImportReadersPage() {
  if (!(await isAuthed())) redirect("/login");
  if (!emailConnected()) redirect("/manage/email");
  return (
    <ManageShell current="email" heading="Import readers" back="/manage/email">
      <p className="text-[15px] leading-relaxed text-ink-2">
        Bring people who already get your newsletter somewhere else. They&rsquo;re added straight away, without having to confirm again, and nothing is
        sent until you email an essay.
      </p>
      <BringList readers={countReaders().confirmed} left={leftThisMonth()} />
    </ManageShell>
  );
}
