import { ActorAvatar } from "@/components/actor-avatar";
import { UnfollowBlog } from "@/components/unfollow-blog";
import type { Blog } from "@/lib/blogs";
import { relative } from "@/lib/relative";

const host = (url: string) => new URL(url).host.replace(/^www\./, "");
/** this many missed answers in a row (about two days) and she is told */
const SILENT = 6;

/** The blogs and newsletters she follows, in People: rows like people's, with their newest post. */
export function BlogList({ blogs, now, justFollowed }: { blogs: Blog[]; now: number; justFollowed?: string }) {
  if (blogs.length === 0) return null;
  const added = blogs.find((b) => b.id === justFollowed);
  return (
    <section aria-label="Blogs and newsletters" className="mt-6">
      {added && (
        <p role="status" className="mb-5 rounded-lg bg-muted px-3 py-2 text-[13.5px]">
          You follow {added.name}. Its latest posts are in your feed, by date, and new ones arrive within about an hour.
        </p>
      )}
      <div className="flex items-baseline justify-between border-b border-foreground pb-2.5">
        <h3 className="font-display text-[22px] leading-none tracking-[-0.02em]">Blogs and newsletters</h3>
        <span className="text-[13.5px] text-muted-foreground tabular-nums">{blogs.length}</span>
      </div>
      <ul className="divide-y">
        {blogs.map((b) => (
          <li key={b.id} className="flex items-center gap-3.5 py-3">
            <ActorAvatar src={b.image} name={b.name} size={36} />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <a href={b.site_url} target="_blank" rel="noopener noreferrer" className="truncate text-[15px] font-semibold hover:underline">
                {b.name}
              </a>
              <span className="mt-0.5 truncate text-[13.5px] text-muted-foreground">
                {b.failures >= SILENT
                  ? `${host(b.site_url)} hasn\u2019t answered for ${relative(b.read_at, now)}`
                  : [host(b.site_url), b.latest?.title, b.latest && relative(b.latest.at, now)].filter(Boolean).join(" \u00b7 ")}
              </span>
            </span>
            <UnfollowBlog id={b.id} name={b.name} />
          </li>
        ))}
      </ul>
    </section>
  );
}
