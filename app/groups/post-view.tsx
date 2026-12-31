import Link from "next/link";
import { ActivityReply } from "@/components/activity-reply";
import { ActorAvatar } from "@/components/actor-avatar";
import { InvitationCard } from "@/components/events/invitation-card";
import { LinkCardView } from "@/components/link-card";
import { RichText } from "@/components/rich-text";
import { eventAt, invitationTo } from "@/lib/events/invitation";
import { isByEmail, type GroupPost } from "@/lib/groups";
import type { JoinedGroup } from "@/lib/joined-groups";
import { linkIn, withoutCardLink } from "@/lib/link-card";
import { ownCardOf } from "@/lib/link-cards";
import { profileHref } from "@/lib/people-href";
import { relative } from "@/lib/relative";
import { NOTE_CLASS } from "@/lib/short-note";
import { withoutMentionRun } from "@/lib/text";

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

/** One post in a group: who wrote it, when, and what they said (in the reading serif, like posts everywhere else), with any pictures. A link to an event of this Publik becomes the event, any other the card links have in posts. With `replyIn`, the host can answer it there. */
export function GroupPostView({ post, now, small = false, authed = false, replyIn = null, openable = true, children }: { post: GroupPost; now: number; small?: boolean; /** the host is looking */ authed?: boolean; replyIn?: JoinedGroup | null; /** its own page can be opened by who is looking */ openable?: boolean; /** what they can do with it */ children?: React.ReactNode }) {
  const who = post.actor_name || post.actor_handle || new URL(post.actor_uri).hostname;
  const href = post.local_id ? null : profileHref(post.actor_handle, post.actor_uri);
  const media = mediaOf(post);
  const said = withoutMentionRun(post.content ?? "");
  const url = linkIn(said);
  const event = url ? eventAt(url) : null;
  const card = url && !event && media.length === 0 ? ownCardOf(url) : null;
  const words = url && (event || card) ? withoutCardLink(said, { url, title: "", text: null, image: null }) : said;
  return (
    <div className="flex gap-3">
      <ActorAvatar src={post.actor_avatar} name={post.actor_name} handle={post.actor_handle} size={small ? 28 : 40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] leading-5">
          {href ? (
            <Link href={href} className="font-semibold hover:underline">
              {who}
            </Link>
          ) : (
            <span className="font-semibold">{who}</span>
          )}
          <span className="text-muted-foreground">
            {" "}
            ·{" "}
            {openable && !isByEmail(post.actor_uri) ? (
              <a href={post.url ?? post.object_uri} className="hover:underline">{relative(post.published_at, now)}</a>
            ) : (
              relative(post.published_at, now)
            )}
          </span>
        </p>
        {post.title && <p className="mt-1 font-display text-[23px] leading-[1.15] tracking-[-0.01em]">{post.title}</p>}
        {words && (
          <p className={`mt-1 whitespace-pre-line break-words text-pretty ${NOTE_CLASS}`}><RichText text={words} internal={authed} tags={false} /></p>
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
        {event && <InvitationCard event={invitationTo(event, now)} authed={authed} className="mt-3" />}
        {card && <LinkCardView card={card} className="mt-3" />}
        {replyIn && <ActivityReply objectUri={post.object_uri} handle={post.actor_handle} group={replyIn} />}
        {children}
      </div>
    </div>
  );
}
