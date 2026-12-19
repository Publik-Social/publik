import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { isAuthed } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { isPrivate } from "@/lib/privacy";
import { PhotoCarousel } from "@/components/photo-carousel";
import { getPost } from "@/lib/posts";
import { repliesToObject } from "@/lib/social";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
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
  // followers-only posts, and everything while her profile is private, are
  // not for the open web; visitors land on the "This profile is private" page
  if ((post.visibility === "private" || isPrivate()) && !(await isAuthed())) redirect("/");
  // a published article is read on its own page (same gate there)
  if (post.full_article && post.slug && post.published_at) redirect(`/a/${post.slug}`);
  const now = requestClock();
  const authed = await isAuthed();
  const profile = getProfile();
  const replies = authed
    ? repliesToObject(`${config.origin.replace(/\/$/, "")}/posts/${id}`)
    : [];

  return (
    <main className="mx-auto flex min-h-screen max-w-[600px] flex-col gap-4 px-3 pt-4 pb-24 sm:px-5">
      <div className="flex items-center gap-2">
        <Link
          href="/"
          aria-label="Back"
          className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-bold tracking-tight">Post</h1>
      </div>
      <article className="surface flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2.5">
        <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={42} />
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[15px] font-semibold">{profile.name}</span>
          <span className="truncate text-[13px] text-muted-foreground">{config.displayHandle}</span>
        </span>
      </div>

      {post.kind === "story" ? (
        post.media.find((m) => m.media_type === "video") ? (
          <video
            controls
            autoPlay
            playsInline
            className="max-h-[70vh] w-full rounded-2xl bg-black object-contain"
            src={post.media.find((m) => m.media_type === "video")!.path}
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={post.media[0]?.path}
            alt={post.media[0]?.alt_text ?? ""}
            className="max-h-[70vh] w-full rounded-2xl object-contain bg-black"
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
                    className="aspect-video w-full rounded-2xl object-cover ring-1 ring-border"
                  />
                );
              }
              return (
                <video
                  controls
                  preload="metadata"
                  className="aspect-video w-full rounded-2xl bg-black"
                  src={videoRow.path}
                  poster={poster?.path}
                />
              );
            })()
          )}
        </>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span>{relative(post.published_at ?? post.created_at, now)}</span>
          {post.kind === "story" && post.expires_at && (
            <span>gone in {Math.max(0, Math.round((new Date(post.expires_at).getTime() - now) / 60_000))}m</span>
          )}
        </div>

        {post.kind === "article" && (
          <h2 className="text-2xl font-bold leading-snug tracking-tight">
            {post.url ? (
              <a href={post.url} className="underline-offset-4 hover:underline">
                {post.title ?? "Untitled"}
              </a>
            ) : (
              post.title ?? "Untitled"
            )}
          </h2>
        )}

        {post.body && <p className="whitespace-pre-line text-[16px] leading-[1.55] text-foreground">{post.body}</p>}

        {post.kind === "photo" && post.media.some((m) => m.alt_text) && (
          <div className="mt-2 rounded-2xl bg-muted/60 p-3">
            <p className="text-xs font-semibold text-muted-foreground">Alt text</p>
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
          <a href={post.url} className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90">
            Read the full piece <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>
      </article>

      {replies.length > 0 && (
        <section className="surface p-4" aria-label="Replies">
          <h2 className="text-[15px] font-semibold">
            Replies <span className="font-normal text-muted-foreground">· {replies.length}</span>
          </h2>
          <ul className="mt-1 flex flex-col divide-y">
            {replies.map((r) => (
              <li key={r.id} className="flex gap-3 py-3">
                <ActorAvatar src={r.actor_avatar} name={r.actor_name} handle={r.actor_handle} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                    <span className="text-[14px] font-semibold text-foreground">{r.actor_name ?? r.actor_handle}</span>
                    {r.actor_handle && <span className="select-all">{r.actor_handle}</span>}
                    {r.occurred_at && <span>· {relative(r.occurred_at, now)}</span>}
                  </p>
                  {r.content && <p className="mt-0.5 whitespace-pre-line break-words text-[15px] leading-[1.5]">{r.content}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
