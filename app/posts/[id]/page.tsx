import Link from "next/link";
import { isAuthed } from "@/lib/auth";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { PhotoCarousel } from "@/components/photo-carousel";
import { getPost, KINDS } from "@/lib/posts";
import { repliesToObject } from "@/lib/social";
import { config } from "@/lib/config";
import { relative, requestClock } from "@/lib/relative";

/**
 * Permalink page for a post. Same URL as the ActivityPub object:
 * browsers get this HTML, federation clients get the JSON — content
 * negotiation through Fedify's proxy decides.
 */
export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = getPost(id);
  if (!post) notFound();
  // ephemerals are for Anna — a stranger's link 404s instead of peeking
  if (post.kind === "story" && !(await isAuthed())) notFound();
  const now = requestClock();
  const authed = await isAuthed();
  const replies = authed
    ? repliesToObject(`${config.origin.replace(/\/$/, "")}/posts/${id}`)
    : [];
  const kindLabel = KINDS.find((k) => k.kind === post.kind)?.label ?? post.kind;

  return (
    <main className="mx-auto flex min-h-screen max-w-[520px] flex-col gap-4 px-5 pt-10 pb-24">
      <p className="text-xs">
        <Link href="/" className="underline-offset-4 hover:underline">
          ← archive
        </Link>
      </p>

      {post.kind === "story" ? (
        post.media.find((m) => m.media_type === "video") ? (
          <video
            controls
            autoPlay
            playsInline
            className="max-h-[70vh] w-full border bg-black object-contain"
            src={post.media.find((m) => m.media_type === "video")!.path}
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={post.media[0]?.path}
            alt={post.media[0]?.alt_text ?? ""}
            className="max-h-[70vh] w-full border object-contain bg-black"
          />
        )
      ) : (
        <>
          {post.kind === "photo" ? (
            <PhotoCarousel postId={post.id} media={post.media} />
          ) : (
            post.kind === "video" &&
            (() => {
              const videoRow = post.media.find((m) => m.media_type === "video");
              if (!videoRow) return null;
              // Spike-era seeds store the poster as an image-mime "video" row.
              const playable = !videoRow.mime.startsWith("image/");
              const poster =
                post.media.find((m) => m.media_type !== "video") ?? (!playable ? videoRow : null);
              if (!playable) {
                return (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={poster?.path ?? ""}
                    alt={poster?.alt_text ?? ""}
                    className="aspect-video w-full border object-cover"
                  />
                );
              }
              return (
                <video
                  controls
                  preload="metadata"
                  className="aspect-video w-full border bg-black"
                  src={videoRow.path}
                  poster={poster?.path}
                />
              );
            })()
          )}
        </>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{relative(post.published_at ?? post.created_at, now)}</span>
          <Badge variant="outline" className="font-normal text-muted-foreground">
            {kindLabel}
          </Badge>
          {post.kind === "story" && post.expires_at && (
            <span>gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m</span>
          )}
        </div>

        {post.kind === "article" && (
          <h1 className="text-2xl font-semibold leading-snug">
            {post.url ? (
              <a href={post.url} className="underline-offset-4 hover:underline">
                {post.title ?? "Untitled"}
              </a>
            ) : (
              post.title ?? "Untitled"
            )}
          </h1>
        )}

        {post.body && <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{post.body}</p>}

        {post.kind === "photo" && post.media.some((m) => m.alt_text) && (
          <div className="mt-2 border-t pt-3">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">alt text</p>
            <ul className="mt-2 flex flex-col gap-1">
              {post.media
                .filter((m) => m.alt_text)
                .map((m, i) => (
                  <li key={m.id} className="text-xs text-muted-foreground">
                    <span className="text-foreground">{i + 1}.</span> {m.alt_text}
                  </li>
                ))}
            </ul>
          </div>
        )}

        {post.url && (
          <a href={post.url} className="mt-2 text-xs underline-offset-4 hover:underline">
            read the full piece ↗
          </a>
        )}
      </div>

      {replies.length > 0 && (
        <section className="mt-4 border-t pt-4" aria-label="Replies">
          <h2 className="text-[11px] tracking-wide text-muted-foreground uppercase">
            replies · {replies.length}
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {replies.map((r) => (
              <li key={r.id} className="border-l-2 border-dashed border-muted-foreground/40 pl-3">
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{r.actor_name ?? r.actor_handle}</span>
                  {r.actor_handle && <span className="ml-1.5 select-all">{r.actor_handle}</span>}
                  {r.occurred_at && <span className="ml-1.5">· {relative(r.occurred_at, now)}</span>}
                </p>
                {r.content && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{r.content}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
