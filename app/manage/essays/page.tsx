import Link from "next/link";
import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { Essays } from "./essays";

export const metadata = { title: "Essays" };

/** Manage > Essays: what she's working on and what goes out by itself. */
export default async function ManageEssaysPage() {
  if (!(await isAuthed())) redirect("/login");
  return (
    <ManageShell
      current="essays"
      action={
        <Link href="/write" className={buttonVariants({ size: "sm" })}>
          New essay
        </Link>
      }
    >
      <Essays />
    </ManageShell>
  );
}
