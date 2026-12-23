import Link from "next/link";
import { redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { PostList } from "@/components/post-list";
import { Empty } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { countPublished, listPublished } from "@/lib/audience";
import { isAuthed } from "@/lib/auth";
import { postLine } from "@/lib/post-line";
import { parseVisibility } from "@/lib/privacy";

export const metadata = { title: "Posts" };

const PAGE = 60;

/** Manage > Posts: what is on her page, and who can see it (lib/audience.ts). */
export default async function ManagePostsPage({ searchParams }: { searchParams: Promise<{ show?: string; who?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const params = await searchParams;
  const show = Math.max(PAGE, Math.min(10_000, Math.floor(Number(params.show)) || PAGE));
  const who = parseVisibility(params.who);
  const n = countPublished();
  const total = who ? n[who] : n.public + n.private;
  const posts = listPublished(show, who);
  const tabs = [
    { key: undefined, name: "All", n: n.public + n.private },
    { key: "public", name: "Everyone", n: n.public },
    { key: "private", name: "Followers only", n: n.private },
  ];
  return (
    <ManageShell current="posts">
      <p className="max-w-[560px] text-[15px] leading-relaxed text-ink-2">Change who can see what&rsquo;s on your page. Essays are changed one at a time, from the menu on the essay. Replies to others and group posts aren&rsquo;t listed.</p>
      <nav aria-label="Who can see them" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link
            key={t.name}
            href={t.key ? `/manage/posts?who=${t.key}` : "/manage/posts"}
            aria-current={t.key === who ? "page" : undefined}
            className={buttonVariants({ size: "sm", variant: t.key === who ? "secondary" : "ghost" })}
          >
            {t.name} {t.n.toLocaleString("en-GB")}
          </Link>
        ))}
      </nav>
      {posts.length === 0 ? <Empty>No posts here.</Empty> : <PostList key={who} archive={false} start="private" list={posts.map(postLine)} />}
      {posts.length < total && (
        <Link href={`/manage/posts?${who ? `who=${who}&` : ""}show=${show + PAGE}`} scroll={false} className={buttonVariants({ variant: "secondary", className: "w-fit" })}>
          Show more
        </Link>
      )}
    </ManageShell>
  );
}
