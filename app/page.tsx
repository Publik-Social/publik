import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { PostCard } from "@/components/post-card";
import { seedIfEmpty } from "@/db/seed";
import { config } from "@/lib/config";
import { KINDS, listPosts, requestNow } from "@/lib/posts";

export default async function Archive({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { kind } = await searchParams;
  seedIfEmpty();
  const now = requestNow();
  const posts = listPosts(kind);
  const stories = !kind || kind === "all" || kind === "story" ? listPosts("story") : [];
  const active = kind && kind !== "all" ? kind : "all";

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-5 pt-14 pb-24">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Publik</h1>
          <p className="mt-1 text-sm text-muted-foreground select-all">{config.displayHandle}</p>
        </div>
        <Button asChild>
          <Link href="/compose">New post</Link>
        </Button>
      </header>

      {stories.length > 0 && active !== "story" && (
        <nav className="flex gap-3 overflow-x-auto pb-1" aria-label="Stories">
          {stories.map((s) => (
            <Link
              key={s.id}
              href={`/?kind=story#post-${s.id}`}
              className="flex shrink-0 items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent"
            >
              <span className="inline-block size-2 rounded-full bg-amber-400/80" aria-hidden />
              <span className="max-w-40 truncate font-serif">{s.body || "story"}</span>
            </Link>
          ))}
        </nav>
      )}

      <nav className="flex flex-wrap items-center gap-1.5" aria-label="Format filters">
        {[
          { kind: "all", label: "All" },
          ...KINDS,
        ].map(({ kind: k, label }) => (
          <Button
            key={k}
            asChild
            variant={active === k ? "default" : "ghost"}
            size="sm"
            className="h-8 rounded-full px-3"
          >
            <Link href={k === "all" ? "/" : `/?kind=${k}`}>{label}</Link>
          </Button>
        ))}
      </nav>

      <Separator />

      <section className="flex flex-col gap-5">
        {posts.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            Nothing here yet — the calm is intentional.
          </p>
        ) : (
          posts.map((post) => (
            <div key={post.id} id={`post-${post.id}`}>
              <PostCard post={post} now={now} />
            </div>
          ))
        )}
      </section>
    </main>
  );
}
