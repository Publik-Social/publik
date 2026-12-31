import Link from "next/link";
import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { PostList } from "@/components/post-list";
import { Empty } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { countArchived, listArchived } from "@/lib/archive";
import { isAuthed } from "@/lib/auth";
import { postLine } from "@/lib/post-line";
import { defaultVisibility } from "@/lib/privacy";

export const metadata = { title: "Archive" };

const PAGE = 60;

/** Manage > Archive: posts only she can see (lib/archive.ts). */
export default async function ManageArchivePage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const show = Math.max(PAGE, Math.min(10_000, Math.floor(Number((await searchParams).show)) || PAGE));
  const total = countArchived();
  const posts = listArchived(show);
  return (
    <ManageShell current="archive">
      <p className="max-w-[560px] text-[15px] leading-relaxed text-ink-2">Only you can see these posts. When you publish one, it goes on your page with its original date, and nothing is sent to your followers.</p>
      {posts.length === 0 ? (
        <Empty>Nothing in your archive.</Empty>
      ) : (
        <PostList archive start={defaultVisibility()} list={posts.map(postLine)} />
      )}
      {posts.length < total && (
        <Link href={`/manage/archive?show=${show + PAGE}`} scroll={false} className={buttonVariants({ variant: "secondary", className: "w-fit" })}>
          Show more
        </Link>
      )}
    </ManageShell>
  );
}
