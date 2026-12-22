import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { isAuthed } from "@/lib/auth";
import { Essays } from "./essays/essays";

export const metadata = { title: "Manage" };

/** Manage: the list on a phone, the first page beside it on a computer. */
export default async function ManagePage() {
  if (!(await isAuthed())) redirect("/login");
  return (
    <ManageShell current="essays" index>
      <Essays />
    </ManageShell>
  );
}
