import Link from "next/link";
import { redirect } from "next/navigation";
import { GroupMark } from "@/app/groups/ui";
import { ManageShell } from "@/components/manage-shell";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { groupLimit } from "@/lib/community";
import { countWaiting, groupHandle, listGroups, listMembers } from "@/lib/groups";

export const metadata = { title: "Groups" };

/** Manage > Groups: straight to the group while there is one, a list when there are more. */
export default async function ManageGroupsPage() {
  if (!(await isAuthed())) redirect("/login");
  const groups = listGroups();
  if (groups.length === 0) redirect("/settings/features/group");
  if (groups.length === 1) redirect(`/manage/groups/${groups[0].id}`);
  return (
    <ManageShell
      current="groups"
      action={
        groups.length < groupLimit() ? (
          <Link href="/settings/features/group" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Start another
          </Link>
        ) : undefined
      }
    >
      <ul className="-mt-4 divide-y">
        {groups.map((g) => {
          const waiting = countWaiting(g.id) + listMembers(g.id, "pending").length;
          return (
            <li key={g.id} className="flex items-center gap-3 py-4">
              <GroupMark name={g.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{g.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{waiting > 0 ? `${waiting} waiting for you` : groupHandle(g.id)}</span>
              </span>
              <Link href={`/manage/groups/${g.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Manage<span className="sr-only"> {g.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </ManageShell>
  );
}
