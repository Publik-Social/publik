import { withoutMentionRun } from "@/lib/text";
import Link from "next/link";
import { ActivityReply } from "@/components/activity-reply";
import { ActorAvatar } from "@/components/actor-avatar";
import { profileHref } from "@/lib/people-href";
import { relative } from "@/lib/relative";
import type { GroupPost } from "@/lib/groups";
import type { JoinedGroup } from "@/lib/joined-groups";

/** A stable warm hue per group (ochre to rose), so tiles sit with people's avatars. */
function warmHue(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return 15 + (h % 75);
}

/** A group's picture until groups get uploads: its first letter on a warm tile. */
export function GroupMark({ name, size = 48 }: { name: string; size?: number }) {
  const letter = (name.trim()[0] ?? "?").toUpperCase();
  const hue = warmHue(name);
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.46),
        background: `linear-gradient(160deg, oklch(0.93 0.035 ${hue}), oklch(0.86 0.05 ${(hue + 30) % 360}))`,
        color: `oklch(0.36 0.07 ${hue})`,
      }}
      className="flex shrink-0 items-center justify-center rounded-(--r-media) font-display"
    >
      {letter}
    </span>
  );
}

type Media = { url: string; type: "image" | "video"; alt: string };

function mediaOf(post: GroupPost): Media[] {
  if (!post.media_json) return [];
  try {
    const list = JSON.parse(post.media_json) as Media[];
    return list.filter((m) => typeof m.url === "string" && /^https?:\/\//.test(m.url)).slice(0, 4);
  } catch {
    return [];
  }
}

/** One post in a group: who wrote it, when, and what they said, with any pictures. With `replyIn`, the host can answer it there. */
export function GroupPostView({ post, now, small = false, lead = false, replyIn = null }: { post: GroupPost; now: number; small?: boolean; lead?: boolean; replyIn?: JoinedGroup | null }) {
  const who = post.actor_name || post.actor_handle || new URL(post.actor_uri).hostname;
  const href = post.local_id ? null : profileHref(post.actor_handle, post.actor_uri);
  const media = mediaOf(post);
  return (
    <div className="flex gap-3">
      <ActorAvatar src={post.actor_avatar} name={post.actor_name} handle={post.actor_handle} size={small ? 28 : 40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] leading-5">
          {href ? (
            <Link href={href} className="font-semibold hover:underline">
              {who}
            </Link>
          ) : (
            <span className="font-semibold">{who}</span>
          )}
          <span className="text-muted-foreground">
            {" "}
            · <a href={post.url ?? post.object_uri} className="hover:underline">{relative(post.published_at, now)}</a>
          </span>
        </p>
        {post.title && <p className="mt-1 font-display text-[23px] leading-[1.15] tracking-[-0.01em]">{post.title}</p>}
        {post.content && (
          <p
            className={`mt-1 whitespace-pre-line break-words ${
              lead ? "font-display text-[19px] leading-[1.45]" : small ? "text-[14.5px] leading-[1.5]" : "text-[15.5px] leading-[1.5]"
            }`}
          >
            {withoutMentionRun(post.content)}
          </p>
        )}
        {media.length > 0 && (
          <div className={`mt-2 grid gap-1.5 ${media.length > 1 ? "grid-cols-2" : ""}`}>
            {media.map((m) =>
              m.type === "video" ? (
                <video key={m.url} src={m.url} controls preload="none" className="w-full rounded-(--r-media) bg-muted" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={m.url} src={m.url} alt={m.alt} loading="lazy" className="aspect-[4/3] w-full rounded-(--r-media) bg-muted object-cover" />
              ),
            )}
          </div>
        )}
        {replyIn && <ActivityReply objectUri={post.object_uri} handle={post.actor_handle} group={replyIn} />}
      </div>
    </div>
  );
}

/** A group's cover: its name set large and cropped, like a magazine's. The name is said again below it. */
export function GroupCover({ name, note, cover }: { name: string; note?: string; cover?: string | null }) {
  if (cover) {
    // her own photo: shown as it is, the date on a quiet label over it
    return (
      <div className="relative h-[150px] overflow-hidden rounded-(--r-media) bg-warm sm:h-[200px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover} alt="" className="size-full object-cover" />
        {note && (
          <span aria-hidden className="absolute top-3 right-3 rounded-lg bg-background/85 px-2 py-1 font-mono text-[10.5px] tracking-[0.08em] text-muted-foreground uppercase backdrop-blur-sm">
            {note}
          </span>
        )}
      </div>
    );
  }
  return (
    <div aria-hidden className="relative h-[118px] overflow-hidden rounded-(--r-media) bg-warm sm:h-[150px]">
      {note && <span className="absolute top-3 right-3.5 font-mono text-[10.5px] tracking-[0.08em] text-muted-foreground uppercase">{note}</span>}
      <span className="absolute -bottom-[0.27em] -left-[0.05em] font-display text-[132px] leading-none tracking-[-0.04em] whitespace-nowrap text-foreground/12 italic sm:text-[170px]">
        {name}
      </span>
    </div>
  );
}

/** "Ines and Johan replied", "Ines, Johan and 3 others replied": who, not how many. */
export function repliedBy(replies: GroupPost[]): string {
  const names: string[] = [];
  for (const r of replies) {
    const n = (r.actor_name || r.actor_handle || "Someone").split(" ")[0];
    if (!names.includes(n)) names.push(n);
  }
  return repliedByNames(names);
}

export function repliedByNames(names: string[]): string {
  if (names.length === 1) return `${names[0]} replied`;
  if (names.length === 2) return `${names[0]} and ${names[1]} replied`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} replied`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others replied`;
}
